import {
  DEFAULT_TRANSFER_CHUNK_BYTES as CHUNK,
  EncryptedTransferAssembler,
  createTransferChunkFrames,
  decodeTransferChunkFrame,
} from '../encryptedChunkTransfer';

const bytes = (length: number, seed = 1) => Uint8Array.from({ length }, (_, i) => (i * 31 + seed) % 251);
const id = (n: number) => n.toString(16).padStart(32, '0');

describe('chunk frames', () => {
  it('round-trips content received out of order with duplicates', async () => {
    const content = bytes(CHUNK * 2 + 5);
    const frames = await createTransferChunkFrames(content);
    expect(frames).toHaveLength(3);
    const assembler = new EncryptedTransferAssembler();
    await assembler.addDecryptedFrame(frames[2]);
    await assembler.addDecryptedFrame(frames[2]);
    await assembler.addDecryptedFrame(frames[0]);
    const done = await assembler.addDecryptedFrame(frames[1]);
    expect(done.complete).toBe(true);
    expect(Buffer.from(done.content as ArrayBuffer).equals(Buffer.from(content))).toBe(true);
  });

  it('rejects truncated and altered frames', async () => {
    const [frame] = await createTransferChunkFrames(bytes(10));
    expect(() => decodeTransferChunkFrame(frame.slice(0, 20))).toThrow(/truncated/i);
    const altered = new Uint8Array(frame.slice(0));
    altered[altered.length - 1] ^= 1;
    await expect(new EncryptedTransferAssembler().addDecryptedFrame(altered.buffer)).rejects.toThrow(/digest/i);
  });
});

describe('assembler limits', () => {
  it('rejects a replay of a completed transfer', async () => {
    const [frame] = await createTransferChunkFrames(bytes(10));
    const assembler = new EncryptedTransferAssembler();
    expect((await assembler.addDecryptedFrame(frame)).complete).toBe(true);
    await expect(assembler.addDecryptedFrame(frame)).rejects.toThrow(/already completed/i);
  });

  it('delivers a transfer only once when the last frame arrives twice at the same time', async () => {
    const [frame] = await createTransferChunkFrames(bytes(10));
    const assembler = new EncryptedTransferAssembler();
    const results = await Promise.allSettled([assembler.addDecryptedFrame(frame), assembler.addDecryptedFrame(frame)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  });

  it('allows a clean retry after a digest failure', async () => {
    const [frame] = await createTransferChunkFrames(bytes(10), id(7));
    const altered = new Uint8Array(frame.slice(0));
    altered[altered.length - 1] ^= 1;
    const assembler = new EncryptedTransferAssembler();
    await expect(assembler.addDecryptedFrame(altered.buffer)).rejects.toThrow(/digest/i);
    expect((await assembler.addDecryptedFrame(frame)).complete).toBe(true);
  });

  it('keeps a transfer that resumes after a long pause', async () => {
    let now = 0;
    const assembler = new EncryptedTransferAssembler(3, 1000, () => now);
    const frames = await createTransferChunkFrames(bytes(CHUNK * 3), id(9));
    await assembler.addDecryptedFrame(frames[0]);
    await assembler.addDecryptedFrame(frames[1]);
    now = 5000;
    expect((await assembler.addDecryptedFrame(frames[2])).complete).toBe(true);
  });

  it('frees slots held by stalled transfers, but not active ones', async () => {
    let now = 0;
    const assembler = new EncryptedTransferAssembler(3, 1000, () => now);
    const starts = await Promise.all([1, 2, 3, 4].map((n) => createTransferChunkFrames(bytes(CHUNK * 3, n), id(n))));
    for (const frames of starts.slice(0, 3)) await assembler.addDecryptedFrame(frames[0]);
    await expect(assembler.addDecryptedFrame(starts[3][0])).rejects.toThrow(/concurrent/i);
    now = 900;
    await assembler.addDecryptedFrame(starts[0][1]); // transfer 1 is still moving
    await assembler.addDecryptedFrame(starts[1][0]); // a duplicate does not keep transfer 2 alive
    now = 1500;
    await expect(assembler.addDecryptedFrame(starts[3][0])).resolves.toMatchObject({ receivedChunks: 1 });
    expect((await assembler.addDecryptedFrame(starts[0][2])).complete).toBe(true);
  });
});
