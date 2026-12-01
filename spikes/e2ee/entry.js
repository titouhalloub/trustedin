import { createSignalProtocolClient } from '@open-e2ee/signal-protocol-sdk/client';
import { inMemoryStore } from '@open-e2ee/signal-protocol-sdk/local/store/memory';
import { generateIdentityKeyPair } from '@open-e2ee/signal-protocol-sdk/keys/generation';
import { indexedDbStore } from '@open-e2ee/signal-protocol-sdk/local/store/web';
import { queueRelay, TTL_MS } from './queue-relay.js';

window.runSpike = async () => {
  const out = { steps: [] };
  let clock = Date.now();
  const relay = queueRelay({ now: () => clock });
  window.relayDebug = relay; window.out = out;
  const step = (name) => out.steps.push(name);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const client = async (userId, storage = inMemoryStore()) => {
    if (!(await storage.getIdentityKey('aci'))) await storage.storeIdentityKey(await generateIdentityKeyPair(), 'aci');
    await relay.server.registerDevice(userId, { deviceId: 1 });
    const c = await createSignalProtocolClient({ identity: { userId, deviceId: 1 }, adapters: { storage, relay: relay.server } });
    out[`${userId}Sync`] = c.syncStatus;
    return c;
  };
  const got = [];
  const alice = await client('alice'); step('alice created');
  const bob = await client('bob'); step('bob created');
  bob.registerHook('onMessageDecrypted', async (m) => { got.push(m.content); });
  out.sendResult = JSON.stringify(await alice.send('bob', 'secret-offline-message')).slice(0, 300); step('sent while bob offline');
  out.queuedWhileOffline = relay.queued('bob');
  out.plaintextOnRelay = relay.wire.some((e) => {
    const c = typeof e.ciphertext === 'string' ? e.ciphertext + atob(e.ciphertext.replace(/[^A-Za-z0-9+/=]/g, '')) : new TextDecoder().decode(e.ciphertext);
    return c.includes('secret-offline-message');
  });
  bob.startRelaySubscription(); await wait(1500); step('bob online');
  out.received = got.map((c) => (typeof c === 'string' ? c : JSON.stringify(c)).slice(0, 120));
  out.queuedAfterDelivery = relay.queued('bob');
  // replay the exact envelope
  const before = got.length; await relay.inject('bob', relay.wire[0].targetDeviceId, relay.wire[0]).catch((e) => { out.replayError = e.name; });
  await wait(500); out.replayDeliveredAgain = got.length > before;
  // tampering: flip one byte, at many positions, in queued messages the recipient has not seen
  const toAlice = []; alice.registerHook('onMessageDecrypted', async (m) => { toAlice.push(m.content); });
  const flip = (env, fraction) => {
    const isText = typeof env.ciphertext === 'string';
    const bytes = isText ? Uint8Array.from(atob(env.ciphertext), (c) => c.charCodeAt(0)) : env.ciphertext.slice();
    const at = Math.min(bytes.length - 1, Math.floor(bytes.length * fraction));
    bytes[at] ^= 1;
    env.ciphertext = isText ? btoa(String.fromCharCode(...bytes)) : bytes;
  };
  const tamperRound = async (label) => {
    const sent = new Set(); const r = { positions: 0, rejected: 0, readUnchanged: 0, readAltered: 0, types: [] };
    for (let i = 0; i <= 20; i++) {
      bob.stopRelaySubscription(); const text = `${label}-${i}`; sent.add(text); const n = got.length;
      await alice.send('bob', text);
      const env = relay.wire.filter((e) => e.targetUserId === 'bob').at(-1);
      if (!r.types.includes(env.messageType)) r.types.push(env.messageType);
      flip(env, i / 20); bob.startRelaySubscription(); await wait(250);
      const fresh = got.slice(n); r.positions++;
      if (fresh.some((c) => !sent.has(c))) r.readAltered++;
      else if (fresh.includes(text)) r.readUnchanged++; else r.rejected++;
    }
    return r;
  };
  out.tamperFirstContact = await tamperRound('first');
  // a reply moves the conversation from first-contact messages to ordinary ones
  alice.startRelaySubscription(); bob.startRelaySubscription(); await bob.send('alice', 'reply'); await wait(1500);
  alice.stopRelaySubscription();
  out.replyReceived = toAlice.includes('reply');
  out.tamperEstablished = await tamperRound('later');
  bob.stopRelaySubscription(); bob.startRelaySubscription(); const m = got.length; await alice.send('bob', 'after-tamper'); await wait(800);
  out.worksAfterTamper = got.slice(m).includes('after-tamper');
  step('tamper checked');
  // saved keys: a recipient on IndexedDB, client closed and reopened
  const inbox = [];
  const openDave = async () => {
    const c = await client('dave', await indexedDbStore());
    c.registerHook('onMessageDecrypted', async (m) => { inbox.push(m.content); });
    c.startRelaySubscription(); return c;
  };
  let dave = await openDave(); const firstKey = await dave.getIdentityPublicKey();
  await alice.send('dave', 'before-restart'); await wait(1500); await dave.stop();
  await alice.send('dave', 'while-closed');
  dave = await openDave(); await wait(1500);
  out.savedKeys = { sameIdentity: (await dave.getIdentityPublicKey()) === firstKey, received: inbox.slice() };
  await dave.stop(); step('restart checked');
  // expiry
  bob.stopRelaySubscription(); await alice.send('bob', 'will-expire'); out.queuedBeforeExpiry = relay.queued('bob');
  clock += TTL_MS + 1; out.queuedAfter30Days = relay.queued('bob');
  // key substitution: the server swaps bob's keys for new ones
  await bob.stop(); relay.forget('bob');
  const events = [];
  alice.registerHook('onIdentityChanged', async () => { events.push('identity-changed'); });
  alice.startRelaySubscription();
  const intruder = await client('bob'); const stolen = [];
  intruder.registerHook('onMessageDecrypted', async (m) => { stolen.push(m.content); });
  intruder.startRelaySubscription();
  const swap = { attempts: [] };
  const aliceBefore = toAlice.length;
  try { await intruder.send('alice', 'from-new-key'); } catch (e) { swap.intruderSendError = e.name; }
  await wait(2000);
  swap.senderReadMessageFromNewKey = toAlice.slice(aliceBefore).includes('from-new-key');
  swap.warnedOnIncoming = events.length > 0;
  for (const text of ['after-swap-1', 'after-swap-2']) {
    try { await alice.send('bob', text); swap.attempts.push('sent'); } catch (e) { swap.attempts.push(`${e.name}: ${e.message.slice(0, 120)}`); }
    await wait(2000);
  }
  out.keySwap = { ...swap, senderWarned: events.length > 0, newKeyHolderRead: stolen };
  await intruder.stop(); step('key swap checked');
  out.unimplemented = [...new Set(relay.unimplemented)]; out.deliveryErrors = relay.deliveryErrors;
  await alice.stop();
  return out;
};
