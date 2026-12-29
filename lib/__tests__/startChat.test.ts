import { startChat } from '../startChat';

const ME = 'me'; const OTHER = 'other';
function setup({ chats = [] as [number, string][], credits = 3, blocked = false, openFails = false, refundFails = false } = {}) {
  const state = { credits, opened: 0 };
  const admin: any = {
    rpc: async (name: string, args: any) => {
      if (name === 'is_blocked_between') return { data: blocked, error: null };
      if (name === 'spend_credits') return state.credits < args.p_amount ? { data: null, error: { message: 'INSUFFICIENT_CREDITS' } } : { data: (state.credits -= args.p_amount), error: null };
      if (name === 'handle_credit_transaction') return refundFails ? { data: null, error: { message: 'down' } } : { data: (state.credits += args.p_amount), error: null };
      throw new Error(name);
    },
    from: () => {
      let user = ''; const query: any = { select: () => query, order: () => query, eq: (_column: string, value: string) => { user = value; return query; },
        range: async (from: number, to: number) => ({ data: chats.filter(([, person]) => person === user).map(([conversation_id], id) => ({ id, conversation_id })).slice(from, to + 1), error: null }) };
      return query;
    },
  };
  const member: any = { rpc: () => ({ maybeSingle: async () => { state.opened += 1; return openFails ? { data: null, error: { message: 'no' } } : { data: { id: 99 }, error: null }; } }) };
  return { state, start: (other = OTHER) => startChat(admin, member, ME, other) };
}
beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => jest.restoreAllMocks());

describe('starting a chat', () => {
  it('takes one credit for a new chat', async () => {
    const { state, start } = setup({ chats: [[1, ME], [2, OTHER]] });
    expect(await start()).toEqual({ status: 200, conversation_id: 99, charged: true, new_balance: 2 }); expect(state.credits).toBe(2);
  });
  it('is free when the chat exists, even without credits', async () => {
    const { state, start } = setup({ credits: 0, chats: [[1, ME], [7, ME], [7, OTHER]] });
    expect(await start()).toEqual({ status: 200, conversation_id: 7, charged: false }); expect(state.opened).toBe(0);
  });
  it('finds an old chat of a member with very many chats', async () => {
    const { start } = setup({ chats: [...Array.from({ length: 1500 }, (_, i): [number, string] => [i + 1, ME]), [1400, OTHER]] });
    expect((await start()).conversation_id).toBe(1400);
  });
  it('gives the credit back when the chat cannot be opened', async () => {
    const { state, start } = setup({ openFails: true }); const answer = await start();
    expect(answer.status).toBe(500); expect(answer.error).toContain('No credit was used'); expect(state.credits).toBe(3);
  });
  it('says so when the credit could not be returned', async () => {
    const { start } = setup({ openFails: true, refundFails: true }); expect((await start()).error).toContain('contact us');
  });
  it('refuses without credits, for a blocked member and for yourself, and takes nothing', async () => {
    const poor = setup({ credits: 0 }); expect((await poor.start()).status).toBe(403); expect(poor.state.opened).toBe(0);
    const blocked = setup({ blocked: true, chats: [[7, ME], [7, OTHER]] }); expect((await blocked.start()).status).toBe(409); expect(blocked.state.credits).toBe(3);
    const self = setup(); expect((await self.start(ME)).status).toBe(400); expect(self.state.credits).toBe(3);
  });
});
