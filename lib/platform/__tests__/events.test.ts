import { inParallel, processEvents } from '../server';

type Options = { events: any[]; delay?: number; failPerson?: string; failFinish?: boolean };
/** A small stand-in for the database: it answers the worker's calls and keeps what was saved. */
function fakeDatabase({ events, delay = 0, failPerson, failFinish }: Options) {
  const log = { finished: new Map<number, string | null>(), finishCalls: 0, calculated: [] as string[], saved: [] as any[], order: [] as string[], running: 0, most: 0 };
  const answer = async (make: () => any) => {
    log.running += 1; log.most = Math.max(log.most, log.running);
    await new Promise((resolve) => setTimeout(resolve, delay));
    log.running -= 1;
    try { return { data: make(), error: null }; } catch (error) { return { data: null, error }; }
  };
  const from = (table: string) => {
    const call: any = { table, ids: {} as Record<string, any>, action: 'select' };
    const result = () => {
      if (table === 'evidence') {
        const person = call.ids.person_id?.[0];
        if (person === failPerson) throw new Error('No answer for this person');
        log.calculated.push(person); log.order.push(`person:${person}`);
        return events.filter((e) => /^evidence/.test(e.type) && e.payload.person_id === person)
          .map((e) => ({ id: e.id, person_id: person, skill_id: e.payload.skill_id, level: 3, source: 'self', strength: 0.2, observed_at: new Date().toISOString(), expires_at: null, status: 'active' }));
      }
      if (table === 'skill_nodes') return (call.ids.id || []).map((id: string) => ({ id, half_life_months: 36 }));
      if (table === 'model_versions') return { id: 'model' };
      if (table === 'skill_states' && call.action === 'upsert') log.saved.push(...call.rows);
      if (table === 'jobs') { log.order.push(`job:${call.ids.id}`); return null; }
      return [];
    };
    const query: any = new Proxy(call, {
      get(_target, key) {
        if (key === 'then') return (ok: any, no: any) => answer(result).then(ok, no);
        return (...args: any[]) => {
          if (key === 'eq' || key === 'in') call.ids[args[0]] = args[1];
          if (key === 'upsert') { call.action = 'upsert'; call.rows = args[0]; }
          if (key === 'delete') call.action = 'delete';
          return query;
        };
      },
    });
    return query;
  };
  const rpc = (name: string, args: any) => answer(() => {
    if (name === 'claim_events') return events.slice(0, args.p_limit);
    if (name === 'finish_event') {
      log.finishCalls += 1;
      if (failFinish) throw new Error('Connection lost');
      log.finished.set(args.p_id, args.p_error); return null;
    }
    return null;
  });
  return { admin: { from, rpc } as any, log };
}
const proof = (id: number, person: string) => ({ id, type: 'evidence.added', payload: { person_id: person, skill_id: `skill-${id}`, evidence_id: `e${id}` } });
const quiet = () => jest.spyOn(console, 'error').mockImplementation(() => undefined);
afterEach(() => jest.restoreAllMocks());

describe('the event worker', () => {
  it('finishes every event and calculates each person once', async () => {
    const events = Array.from({ length: 24 }, (_, i) => proof(i + 1, `p${i % 5}`));
    const { admin, log } = fakeDatabase({ events });
    expect(await processEvents(admin, 25)).toEqual({ done: 24, failed: 0 });
    expect([...log.calculated].sort()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(log.saved).toHaveLength(24); expect(log.finishCalls).toBe(24);
    expect([...log.finished.values()].every((problem) => problem === null)).toBe(true);
  });
  it('keeps one person’s problem away from the others', async () => {
    quiet();
    const { admin, log } = fakeDatabase({ events: [proof(1, 'good'), proof(2, 'bad'), proof(3, 'bad'), proof(4, 'fine')], failPerson: 'bad' });
    expect(await processEvents(admin, 25)).toEqual({ done: 2, failed: 2 });
    expect(log.finished.get(1)).toBeNull(); expect(log.finished.get(4)).toBeNull();
    expect(log.finished.get(2)).toBe('No answer for this person'); expect(log.finished.get(3)).toBe('No answer for this person');
  });
  it('starts with new hires, then proof, then jobs, and reads each job once', async () => {
    const job = (id: number) => ({ id, type: 'job.published', payload: { job_id: 7 } });
    const { admin, log } = fakeDatabase({ events: [job(1), proof(2, 'p'), job(3), { id: 4, type: 'application.stage_changed', payload: { job_id: 9, person_id: 'h', stage: 'hired' } }] });
    expect(await processEvents(admin, 25)).toEqual({ done: 4, failed: 0 });
    expect(log.order).toEqual(['job:9', 'person:p', 'job:7']);
  });
  it('works on several events at once, but never more than eight', async () => {
    const { admin, log } = fakeDatabase({ events: Array.from({ length: 25 }, (_, i) => proof(i + 1, `p${i}`)), delay: 2 });
    await processEvents(admin, 25);
    expect(log.most).toBeGreaterThan(4); expect(log.most).toBeLessThanOrEqual(8);
  });
  it('stops when results cannot be saved', async () => {
    const { admin, log } = fakeDatabase({ events: Array.from({ length: 25 }, (_, i) => proof(i + 1, `p${i}`)), failFinish: true });
    await expect(processEvents(admin, 25)).rejects.toThrow('Connection lost');
    expect(log.finishCalls).toBeLessThanOrEqual(8); expect(log.running).toBe(0);
  });
  it('accepts an empty list', async () => { await expect(inParallel([], 8, async () => undefined)).resolves.toBeUndefined(); });
});
