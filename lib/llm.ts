// Provider-neutral chat with tool calling, used by the scoring agent and the recruiter assistant.
// The provider is picked from server environment variables (never from the browser):
//   LLM_PROVIDER      optional: openrouter | openai | anthropic | custom (default: first key found, in that order)
//   OPENROUTER_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY
//   LLM_BASE_URL + LLM_API_KEY   any OpenAI-compatible endpoint ("custom")
//   LLM_MODEL         optional model id (falls back to SCORING_AGENT_MODEL, then a per-provider default)
//   LLM_MAX_TOKENS    optional cap on tokens per reply (default 4096; lower it if your credit balance is small)

export interface ToolDef { name: string; description: string; input_schema: Record<string, unknown> }
export interface ToolCall { id: string; name: string; input: any }
export interface ToolResult { id: string; content: string; isError?: boolean }
export interface Provider { kind: 'openrouter' | 'openai' | 'anthropic' | 'custom'; apiKey: string; baseUrl: string; model: string }
export interface Step { ok: boolean; status?: number; error?: string; text: string; toolCalls: ToolCall[] }

const DEFAULT_MODEL: Record<Provider['kind'], string> = {
  anthropic: 'claude-sonnet-5-5',
  openrouter: 'anthropic/claude-sonnet-4.6',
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
    return { kind, apiKey, baseUrl, model: env.LLM_MODEL || env.SCORING_AGENT_MODEL || DEFAULT_MODEL[kind] };
  };
  if (wanted === 'openrouter' || wanted === 'openai' || wanted === 'anthropic' || wanted === 'custom') return pick(wanted);
  return pick('openrouter') || pick('openai') || pick('anthropic') || pick('custom');
}

// Reply-size cap. Providers such as OpenRouter reject a request whose maximum cost exceeds the account's remaining credit.
const maxTokens = (): number => {
  const n = Number(process.env.LLM_MAX_TOKENS);
  return Number.isFinite(n) && n > 0 ? Math.min(8192, Math.max(256, Math.round(n))) : 4096;
};

export const providerHint = 'No AI provider is configured. Set OPENROUTER_API_KEY (or OPENAI_API_KEY, ANTHROPIC_API_KEY, or LLM_BASE_URL with LLM_API_KEY) on the server.';

export class Conversation {
  private messages: any[] = [];
  private pending: ToolCall[] = [];

  constructor(private provider: Provider, private system: string, private tools: ToolDef[], firstUserMessage: string) {
    this.messages.push({ role: 'user', content: firstUserMessage });
  }

  // One model call over the history so far. The assistant reply is added to the history.
  async step(): Promise<Step> {
    const p = this.provider;
    const anthropic = p.kind === 'anthropic';
    const url = anthropic ? `${p.baseUrl}/v1/messages` : `${p.baseUrl}/chat/completions`;
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    let body: any;
    if (anthropic) {
      headers['x-api-key'] = p.apiKey;
      headers['anthropic-version'] = '2023-06-01';
      body = { model: p.model, max_tokens: maxTokens(), system: this.system, tools: this.tools, messages: this.messages };
    } else {
      headers.authorization = `Bearer ${p.apiKey}`;
      if (p.kind === 'openrouter') {
        headers['X-Title'] = 'TrustedIn';
        if (process.env.NEXT_PUBLIC_SITE_URL) headers['HTTP-Referer'] = process.env.NEXT_PUBLIC_SITE_URL;
      }
      body = {
        model: p.model,
        max_tokens: maxTokens(),
        messages: [{ role: 'system', content: this.system }, ...this.messages],
        tools: this.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })),
      };
    }

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      // The provider's own message (e.g. "No auth credentials found", "model not found") is safe to show: it never contains the key.
      const raw = await res.text().catch(() => '');
      let error = raw.slice(0, 160);
      try { const j = JSON.parse(raw); error = String(j?.error?.message || j?.message || error).slice(0, 160); } catch { /* not JSON */ }
      console.error(`[llm] ${p.kind} model=${p.model} status=${res.status} error=${error}`);
      return { ok: false, status: res.status, error, text: '', toolCalls: [] };
    }
    const json = await res.json().catch(() => null);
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
