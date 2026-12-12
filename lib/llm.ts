// Provider-neutral chat with tool calling, used by the scoring agent and the recruiter assistant.
// The provider is picked from server environment variables (never from the browser):
//   LLM_PROVIDER      optional: openrouter | openai | anthropic | custom (default: first key found, in that order)
//   OPENROUTER_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY
//   LLM_BASE_URL + LLM_API_KEY   any OpenAI-compatible endpoint ("custom")
//   LLM_MODEL         optional model id, or several separated by commas (tried in order when one is unavailable,
//                     out of credit or rate limited). Falls back to SCORING_AGENT_MODEL, then a per-provider default.
//                     OpenRouter default: free models, so it works without credit.
//   LLM_MAX_TOKENS    optional cap on tokens per reply (default 4096; lower it if your credit balance is small)

export interface ToolDef { name: string; description: string; input_schema: Record<string, unknown> }
export interface ToolCall { id: string; name: string; input: any }
export interface ToolResult { id: string; content: string; isError?: boolean }
export interface Provider { kind: 'openrouter' | 'openai' | 'anthropic' | 'custom'; apiKey: string; baseUrl: string; models: string[] }
export interface Attempt { model: string; status?: number; error?: string }
export interface Step { ok: boolean; status?: number; error?: string; text: string; toolCalls: ToolCall[]; model?: string; attempts?: Attempt[] }

const DEFAULT_MODEL: Record<Provider['kind'], string> = {
  anthropic: 'claude-sonnet-5-5',
  // Free models with native tool calling, then OpenRouter's free router (it picks a free model that supports tools).
  openrouter: 'google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free,nvidia/nemotron-3.5-super-vl:free,openrouter/free',
  openai: 'gpt-4o',
  custom: 'gpt-4o',
};

export function resolveProvider(): Provider | null {
  const env = process.env;
  const wanted = (env.LLM_PROVIDER || '').toLowerCase();
  const pick = (kind: Provider['kind']): Provider | null => {
    const keys = { openrouter: env.OPENROUTER_API_KEY, openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY, custom: env.LLM_API_KEY };
    const apiKey = keys[kind];
    if (!apiKey) return null;
    const baseUrl = kind === 'openrouter' ? 'https://openrouter.ai/api/v1'
      : kind === 'openai' ? 'https://api.openai.com/v1'
      : kind === 'anthropic' ? 'https://api.anthropic.com'
      : (env.LLM_BASE_URL || '').replace(/\/+$/, '');
    if (!baseUrl.startsWith('https://')) return null;
    return { kind, apiKey, baseUrl, models: (env.LLM_MODEL || env.SCORING_AGENT_MODEL || DEFAULT_MODEL[kind]).split(',').map((m) => m.trim()).filter(Boolean) };
  };
  if (wanted === 'openrouter' || wanted === 'openai' || wanted === 'anthropic' || wanted === 'custom') return pick(wanted);
  return pick('openrouter') || pick('openai') || pick('anthropic') || pick('custom');
}

// Reply-size cap. Providers such as OpenRouter reject a request whose maximum cost exceeds the account's remaining credit.
// Optional LLM_REASONING_EFFORT = low | medium | high | none. Lower effort makes "thinking" models (e.g. Gemini 3)
// answer faster. Unset = the provider's default. 'none' only works on models that allow thinking to be turned off.
const reasoningEffort = (): string | null => {
  const v = (process.env.LLM_REASONING_EFFORT || '').trim().toLowerCase();
  return ['none', 'low', 'medium', 'high'].includes(v) ? v : null;
};

const maxTokens = (): number => {
  const n = Number(process.env.LLM_MAX_TOKENS);
  return Number.isFinite(n) && n > 0 ? Math.min(8192, Math.max(256, Math.round(n))) : 4096;
};

export const providerHint = 'No AI provider is configured. Set OPENROUTER_API_KEY (or OPENAI_API_KEY, ANTHROPIC_API_KEY, or LLM_BASE_URL with LLM_API_KEY) on the server.';

export class Conversation {
  private messages: any[] = [];
  private pending: ToolCall[] = [];

  // Total time this conversation may spend waiting on models (Vercel stops the function at 60 s).
  private deadline = Date.now() + (Number(process.env.LLM_BUDGET_MS) || 55000);

  constructor(private provider: Provider, private system: string, private tools: ToolDef[], firstUserMessage: string) {
    this.messages.push({ role: 'user', content: firstUserMessage });
  }

  // One model call over the history so far. The assistant reply is added to the history.
  // If a model is unavailable, out of credit, rate limited or erroring, the next configured model is tried.
  async step(): Promise<Step> {
    let last: Step = { ok: false, status: 500, error: 'No model configured.', text: '', toolCalls: [] };
    const attempts: Attempt[] = [];
    const models = this.provider.models;
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const remaining = this.deadline - Date.now();
      if (remaining < 3000) {
        last = { ok: false, status: 408, error: 'Out of time.', text: '', toolCalls: [] };
        attempts.push({ model, status: 408, error: 'Skipped: out of time' });
        break;
      }
      // Each model gets a slice so a slow one cannot eat the whole budget; the last one gets what is left.
      const slice = i === models.length - 1 ? remaining : Math.min(remaining, Number(process.env.LLM_MODEL_TIMEOUT_MS) || 20000);
      last = await this.run(model, slice);
      if (!last.ok) attempts.push({ model, status: last.status, error: last.error });
      last.model = model;
      last.attempts = attempts;
      if (last.ok || ![402, 404, 408, 429, 500, 502, 503, 504].includes(last.status ?? 0)) return last;
    }
    return last;
  }

  private async run(model: string, timeoutMs: number): Promise<Step> {
    const p = this.provider;
    const anthropic = p.kind === 'anthropic';
    const url = anthropic ? `${p.baseUrl}/v1/messages` : `${p.baseUrl}/chat/completions`;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    let body: any;
    if (anthropic) {
      headers['x-api-key'] = p.apiKey;
      headers['anthropic-version'] = '2023-06-01';
      body = { model, max_tokens: maxTokens(), system: this.system, tools: this.tools, messages: this.messages };
    } else {
      headers.authorization = `Bearer ${p.apiKey}`;
      if (p.kind === 'openrouter') {
        headers['X-Title'] = 'TrustedIn';
        if (process.env.NEXT_PUBLIC_SITE_URL) headers['HTTP-Referer'] = process.env.NEXT_PUBLIC_SITE_URL;
      }
      body = {
        model,
        max_tokens: maxTokens(),
        messages: [{ role: 'system', content: this.system }, ...this.messages],
        tools: this.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })),
      };
      // Gemini thinks for a long time by default (~50s per draft). Its docs list reasoning_effort low|medium|high, so
      // default to low on Gemini's endpoint; LLM_REASONING_EFFORT overrides it.
      const effort = reasoningEffort() ?? (p.baseUrl.includes('generativelanguage.googleapis.com') ? 'low' : null);
      if (effort) {
        // OpenRouter uses a `reasoning` object; OpenAI-compatible APIs (OpenAI, Gemini) use `reasoning_effort`.
        if (p.kind === 'openrouter') { if (effort !== 'none') body.reasoning = { effort }; }
        else body.reasoning_effort = effort;
      }
    }

    const signal = AbortSignal.timeout(timeoutMs);
    let res: Response;
    try {
      res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
    } catch (e: any) {
      const timedOut = e?.name === 'TimeoutError' || e?.name === 'AbortError';
      const error = timedOut ? `No answer after ${Math.round(timeoutMs / 1000)}s` : `Network error: ${String(e?.message || e).slice(0, 100)}`;
      console.error(`[llm] ${p.kind} model=${model} status=${timedOut ? 408 : 502} error=${error}`);
      return { ok: false, status: timedOut ? 408 : 502, error, text: '', toolCalls: [] };
    }
    if (!res.ok) {
      // The provider's own message (e.g. "No auth credentials found", "model not found") is safe to show: it never contains the key.
      const raw = await res.text().catch(() => '');
      let error = raw.slice(0, 160);
      try { const j = JSON.parse(raw); error = String(j?.error?.message || j?.message || error).slice(0, 160); } catch { /* not JSON */ }
      console.error(`[llm] ${p.kind} model=${model} status=${res.status} error=${error}`);
      return { ok: false, status: res.status, error, text: '', toolCalls: [] };
    }
    const json = await res.json().catch(() => null); // body read is covered by the same timeout signal
    if (!json) return { ok: false, status: 502, error: 'Unreadable response from the provider.', text: '', toolCalls: [] };

    let text = '';
    let calls: ToolCall[] = [];
    if (anthropic) {
      this.messages.push({ role: 'assistant', content: json.content });
      const blocks: any[] = json.content || [];
      text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      calls = blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: b.input || {} }));
    } else {
      const msg = json.choices?.[0]?.message;
      if (!msg) return { ok: false, status: 502, error: String(json.error?.message || 'The provider returned no message.').slice(0, 160), text: '', toolCalls: [] };
      this.messages.push(msg);
      text = typeof msg.content === 'string' ? msg.content : '';
      calls = (msg.tool_calls || []).map((c: any) => {
        let input: any = {};
        try { input = JSON.parse(c.function?.arguments || '{}'); } catch { /* malformed arguments: treated as empty */ }
        return { id: c.id, name: c.function?.name, input };
      });
    }
    this.pending = calls;
    return { ok: true, text, toolCalls: calls };
  }

  // Answers the tool calls of the last step. Calls that were not executed get a stub so the history stays valid.
  addToolResults(results: ToolResult[]) {
    const byId = new Map(results.map((r) => [r.id, r]));
    const all = this.pending.map((c) => byId.get(c.id) || { id: c.id, content: 'Not executed.', isError: true });
    if (this.provider.kind === 'anthropic') {
      this.messages.push({
        role: 'user',
        content: all.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })),
      });
    } else {
      for (const r of all) this.messages.push({ role: 'tool', tool_call_id: r.id, content: r.content });
    }
    this.pending = [];
  }
}
