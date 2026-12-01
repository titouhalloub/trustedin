import { P2PDataChannel, P2PSignal, validateP2PSignal } from '../p2pDataChannel';

const sdp = 'v=0\r\n';
const relayLine = 'candidate:1 1 udp 41885439 203.0.113.9 50000 typ relay raddr 0.0.0.0 rport 0';
const hostLine = 'candidate:1 1 udp 2122260223 192.0.2.4 50000 typ host';

function fakes() {
  const channel: any = {
    readyState: 'open', bufferedAmount: 0, bufferedAmountLowThreshold: 0, binaryType: 'blob',
    send: jest.fn(), close: jest.fn(),
  };
  const peer: any = {
    connectionState: 'new', signalingState: 'stable', remoteDescription: null,
    createDataChannel: jest.fn(() => channel),
    createOffer: jest.fn(async () => ({ type: 'offer', sdp })),
    createAnswer: jest.fn(async () => ({ type: 'answer', sdp })),
    setLocalDescription: jest.fn(async (d: any) => { peer.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; }),
    setRemoteDescription: jest.fn(async (d: any) => { await Promise.resolve(); peer.remoteDescription = d; peer.signalingState = d.type === 'offer' ? 'have-remote-offer' : 'stable'; }),
    addIceCandidate: jest.fn(async () => undefined),
    close: jest.fn(),
  };
  (globalThis as any).RTCPeerConnection = jest.fn(() => peer);
  return { channel, peer };
}

const make = (extra: Record<string, unknown> = {}) => {
  const sendSignal = jest.fn(async (_signal: P2PSignal) => undefined);
  const transport = new P2PDataChannel({ sendSignal, onEncryptedPayload: jest.fn(), ...extra });
  return { transport, sendSignal };
};
const offer: P2PSignal = { kind: 'description', description: { type: 'offer', sdp } };

describe('replayed descriptions', () => {
  it('answers an offer once and rejects a replay after the state returns to stable', async () => {
    fakes();
    const { transport, sendSignal } = make();
    await transport.handleSignal(offer);
    await expect(transport.handleSignal(offer)).rejects.toThrow(/already/i);
    expect(sendSignal).toHaveBeenCalledTimes(1);
  });

  it('rejects a second copy delivered while the first is still being applied', async () => {
    const { peer } = fakes();
    const { transport } = make();
    const results = await Promise.allSettled([transport.handleSignal(offer), transport.handleSignal(offer)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(peer.setRemoteDescription).toHaveBeenCalledTimes(1);
  });

  it('allows a retry when applying the description failed', async () => {
    const { peer } = fakes();
    peer.setRemoteDescription.mockRejectedValueOnce(new Error('bad sdp'));
    const { transport } = make();
    await expect(transport.handleSignal(offer)).rejects.toThrow('bad sdp');
    await expect(transport.handleSignal(offer)).resolves.toBeUndefined();
  });
});

describe('relay candidates', () => {
  it('rejects a relay candidate from the remote peer', () => {
    expect(() => validateP2PSignal({ kind: 'candidate', candidate: { candidate: relayLine } })).toThrow(/relay/i);
  });
  it('rejects a relay candidate embedded in a description', () => {
    expect(() => validateP2PSignal({ kind: 'description', description: { type: 'offer', sdp: `${sdp}a=${relayLine}\r\n` } })).toThrow(/relay/i);
  });
  it('accepts direct candidates', () => {
    expect(() => validateP2PSignal({ kind: 'candidate', candidate: { candidate: hostLine } })).not.toThrow();
    expect(() => validateP2PSignal({ kind: 'description', description: { type: 'offer', sdp: `${sdp}a=${hostLine}\r\n` } })).not.toThrow();
  });
});

describe('channel readiness and backpressure', () => {
  it('reports when the channel opens', async () => {
    const { channel } = fakes();
    const onOpen = jest.fn();
    const { transport } = make({ onOpen });
    await transport.start();
    channel.onopen();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('waits for the buffer to drain, then sends a copy taken at call time', async () => {
    const { channel } = fakes();
    const { transport } = make();
    await transport.start();
    channel.bufferedAmount = 1024 * 1024;
    const data = new Uint8Array([1, 2, 3]);
    const pending = transport.sendWhenReady(data);
    data[0] = 9;
    await Promise.resolve();
    expect(channel.send).not.toHaveBeenCalled();
    channel.bufferedAmount = 0;
    channel.onbufferedamountlow();
    await pending;
    expect(Array.from(channel.send.mock.calls[0][0] as Uint8Array)).toEqual([1, 2, 3]);
    expect(channel.bufferedAmountLowThreshold).toBeGreaterThan(0);
  });

  it.each(['transport closed', 'channel closed'])('stops waiting when the %s', async (how) => {
    const { channel } = fakes();
    const { transport } = make();
    await transport.start();
    channel.bufferedAmount = 1024 * 1024;
    const pending = transport.sendWhenReady(new Uint8Array([1]));
    if (how === 'transport closed') transport.close();
    else { channel.readyState = 'closed'; channel.onclose(); }
    await expect(pending).rejects.toThrow(/closed|not connected/i);
    expect(channel.send).not.toHaveBeenCalled();
  });

  it('rejects invalid payloads without waiting', async () => {
    const { channel } = fakes();
    const { transport } = make();
    await transport.start();
    channel.bufferedAmount = 1024 * 1024;
    await expect(transport.sendWhenReady(new Uint8Array(16 * 1024 + 1))).rejects.toThrow(/16 KiB/i);
  });
});

describe('connection failures', () => {
  it('stops waiting senders when the connection fails', async () => {
    const { channel, peer } = fakes();
    const { transport } = make({ onError: jest.fn() });
    await transport.start();
    channel.bufferedAmount = 1024 * 1024;
    const pending = transport.sendWhenReady(new Uint8Array([1]));
    peer.connectionState = 'failed';
    peer.onconnectionstatechange();
    await expect(pending).rejects.toThrow(/failed/i);
  });

  it('still answers an offer when one early candidate is rejected', async () => {
    const { peer } = fakes();
    peer.addIceCandidate.mockRejectedValueOnce(new Error('bad candidate'));
    const onError = jest.fn();
    const { transport, sendSignal } = make({ onError });
    await transport.handleSignal({ kind: 'candidate', candidate: { candidate: hostLine } });
    await transport.handleSignal({ kind: 'candidate', candidate: { candidate: hostLine } });
    await transport.handleSignal(offer);
    expect(peer.addIceCandidate).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(sendSignal).toHaveBeenCalledTimes(1);
  });
});
