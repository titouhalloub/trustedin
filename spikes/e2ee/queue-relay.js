// Trial-only in-memory relay: public keys plus ciphertext held until delivered or expired.
// Not secure for production: no authentication, no authorization, no persistence.
export const TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function queueRelay({ now = Date.now } = {}) {
  const identities = new Map(), devices = new Map(), prekeys = new Map();
  const queues = new Map(), subscribers = new Map(), ids = new Set();
  const wire = [], unimplemented = [];
  const key = (u, d) => `${u}/${d}`;
  const keysOf = (u, d) => { if (!prekeys.has(key(u, d))) prekeys.set(key(u, d), []); return prekeys.get(key(u, d)); };
  const last = (u, d, type) => keysOf(u, d).filter((k) => k.type === type).at(-1) ?? null;
  const meta = (k) => k && { keyId: k.keyId, createdAt: k.createdAt, expiresAt: k.createdAt + TTL_MS, publicKey: k.publicKey };
  const upload = (u, d, list) => {
    for (const k of list) {
      const all = keysOf(u, d), i = all.findIndex((x) => x.type === k.type && x.keyId === k.keyId);
      if (i >= 0) all.splice(i, 1);
      all.push({ ...k, createdAt: now() });
    }
  };
  const inventory = (u, d) => ({
    ecSignedPreKey: meta(last(u, d, 'ecSignedPreKey')),
    kemLastResortPreKey: meta(last(u, d, 'kemLastResortPreKey')),
    ecOneTimePreKeyCount: keysOf(u, d).filter((k) => k.type === 'ecPreKey').length,
    kemOneTimePreKeyCount: keysOf(u, d).filter((k) => k.type === 'kemOneTimePreKey').length,
  });
  const take = (u, d, type) => {
    const all = keysOf(u, d), i = all.findIndex((k) => k.type === type);
    return i < 0 ? null : all.splice(i, 1)[0];
  };
  const purge = (q) => { for (const [id, e] of q) if (e.expiresAt <= now()) q.delete(id); };
  const deliver = async (k) => {
    const s = subscribers.get(k), q = queues.get(k);
    if (!s || !q) return;
    purge(q);
    for (const e of [...q.values()]) {
      try { await s(e.envelope); } catch (error) { api.deliveryErrors.push(String(error?.name ?? error)); }
    }
  };
  const state = { state: 'connected' };
  const impl = {
    relayConnectionState: state,
    subscribeRelayConnectionState(listener) { listener(state); return () => {}; },
    async registerDevice(u, reg) {
      const list = devices.get(u) ?? [];
      const deviceId = reg.deviceId ?? list.length + 1;
      if (!list.some((d) => d.deviceId === deviceId)) list.push({ deviceId, registered: true, linked: true, enabled: true, createdAt: now() });
      devices.set(u, list);
      return deviceId;
    },
    async getDevices(u) { return devices.get(u) ?? []; },
    async getActiveDevices(u) { return (devices.get(u) ?? []).map((d) => ({ userId: u, deviceId: d.deviceId })); },
    async removeDevice(u, d) { devices.set(u, (devices.get(u) ?? []).filter((x) => x.deviceId !== d)); },
    async provisionIdentityKey(r) { identities.set(`${r.userId}/${r.identityType ?? 'aci'}`, r); },
    async rotateIdentityKey(r) { identities.set(`${r.userId}/${r.identityType ?? 'aci'}`, { ...identities.get(`${r.userId}/${r.identityType ?? 'aci'}`), ...r }); },
    async getIdentityKey(u, t = 'aci') { return identities.get(`${u}/${t}`)?.identity ?? null; },
    async uploadPreKeys(u, d, list) { upload(u, d, list); },
    async publishPlannedPreKeys(u, d, plan) { upload(u, d, await plan(inventory(u, d))); },
    async getPreKeyInventory(u, d) { return inventory(u, d); },
    async getPreKeyCount(u, d, type) { return inventory(u, d)[type === 'ec' ? 'ecOneTimePreKeyCount' : 'kemOneTimePreKeyCount']; },
    async clearStaleKemPreKeys() { return { cleared: 0 }; },
    async getEcSignedPreKeyMetadata(u, d) { return meta(last(u, d, 'ecSignedPreKey')); },
    async getKemLastResortPreKeyMetadata(u, d) { return meta(last(u, d, 'kemLastResortPreKey')); },
    async fetchPreKeyBundle(u, d) {
      const id = identities.get(`${u}/aci`), signed = last(u, d, 'ecSignedPreKey');
      if (!id || !signed) return null;
      const pick = (k) => k && { keyId: k.keyId, publicKey: k.publicKey, signature: k.signature };
      return { registrationId: id.registrationId, deviceId: d, identity: id.identity, ecSignedPreKey: pick(signed),
        ecOneTimePreKey: pick(take(u, d, 'ecPreKey')), kemLastResortPreKey: pick(last(u, d, 'kemLastResortPreKey')),
        kemOneTimePreKey: pick(take(u, d, 'kemOneTimePreKey')) };
    },
    async send(envelope) {
      const id = envelope.id ?? envelope.clientMessageId ?? crypto.randomUUID();
      const k = key(envelope.targetUserId, envelope.targetDeviceId), stamped = { ...envelope, id, serverTimestamp: now() };
      wire.push(stamped);
      const duplicate = ids.has(`${k}/${id}`);
      if (!duplicate) {
        ids.add(`${k}/${id}`);
        if (!queues.has(k)) queues.set(k, new Map());
        queues.get(k).set(id, { envelope: stamped, expiresAt: now() + TTL_MS });
        queueMicrotask(() => deliver(k));
      }
      return { messageId: id, serverTimestamp: stamped.serverTimestamp, duplicate, expiresAt: now() + TTL_MS };
    },
    subscribe(u, d, onEnvelope) { const k = key(u, d); subscribers.set(k, onEnvelope); queueMicrotask(() => deliver(k)); return () => subscribers.delete(k); },
    async markDelivered(id) { for (const q of queues.values()) q.delete(id); },
  };
  const api = {
    wire, unimplemented, deliveryErrors: [],
    // Simulates a server that forgets an account so another key can take its place.
    forget(u) {
      for (const m of [identities, prekeys, queues]) for (const k of [...m.keys()]) if (k.startsWith(`${u}/`)) m.delete(k);
      devices.delete(u);
    },
    queued: (u) => [...queues].filter(([k]) => k.startsWith(`${u}/`)).reduce((n, [, q]) => { purge(q); return n + q.size; }, 0),
    inject: async (u, d, envelope) => subscribers.get(key(u, d))?.(envelope),
    server: new Proxy(impl, { get(t, p) {
      if (p in t || typeof p !== 'string' || p === 'then') return t[p];
      unimplemented.push(p); return undefined;
    } }),
  };
  return api;
}
