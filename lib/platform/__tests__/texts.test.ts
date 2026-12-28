import { translateTexts, usable } from '@/pages/api/v1/texts';

describe('machine translation', () => {
  const before = { ...process.env }; const realFetch = global.fetch;
  afterEach(() => { process.env = { ...before }; global.fetch = realFetch; });
  const answer = (translations: unknown) => { global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '', tool_calls: [{ id: '1', function: { name: 'save_translations', arguments: JSON.stringify({ translations }) } }] } }] }) })) as any; };
  it('keeps only translations with the same {values}', async () => {
    process.env.LLM_PROVIDER = 'openai'; process.env.OPENAI_API_KEY = 'test';
    answer([{ n: 1, text: 'Stufe {n}' }, { n: 2, text: 'Speichern' }, { n: 3, text: 'Ohne Platzhalter' }, { n: 9, text: 'Nichts' }]);
    expect([...(await translateTexts(['Level {n}', 'Save', 'People: {n}'], 'German'))]).toEqual([['Level {n}', 'Stufe {n}'], ['Save', 'Speichern']]);
  });
  it('returns nothing when the answer is unusable or no provider is set', async () => {
    process.env.LLM_PROVIDER = 'openai'; process.env.OPENAI_API_KEY = 'test'; answer('nonsense');
    expect((await translateTexts(['Save'], 'German')).size).toBe(0);
    delete process.env.OPENAI_API_KEY; expect((await translateTexts(['Save'], 'German')).size).toBe(0);
  });
  it('refuses empty and oddly long texts', () => { expect(usable('Save', ' ')).toBe(false); expect(usable('Save', 'x'.repeat(100))).toBe(false); expect(usable('Save', 'Guardar')).toBe(true); });
});
