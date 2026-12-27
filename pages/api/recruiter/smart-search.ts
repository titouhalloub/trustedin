import type { NextApiRequest, NextApiResponse } from 'next';
import { requireRecruiter } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rateLimit';
import { Conversation, resolveProvider, type ToolDef } from '@/lib/llm';

export const config = { maxDuration: 30 };

const SYSTEM = `You turn a recruiter's request for candidates into search criteria. Call save_criteria exactly once.
- skills: concrete technologies or abilities (e.g. "React", "Node.js", "Figma"), canonical names.
- keywords: other words that should appear in a profile (role titles like "frontend", industries, domains).
- locations: cities or countries where the candidate should live. Put "remote" in open_to_work, not here.
- min_years / max_years: years of experience (e.g. "senior" ~ 5+, "junior" ~ 0-2, "3+ years" min 3). Omit if not implied.
- open_to_work: "remote", "hybrid" or "on-site" only if the request says so.
- languages: spoken languages if requested.
Only include what the request actually asks for. Do not invent requirements.`;

const TOOLS: ToolDef[] = [{
  name: 'save_criteria',
  description: 'Save the structured search criteria.',
  input_schema: {
    type: 'object',
    properties: {
      skills: { type: 'array', items: { type: 'string' } },
      keywords: { type: 'array', items: { type: 'string' } },
      locations: { type: 'array', items: { type: 'string' } },
      languages: { type: 'array', items: { type: 'string' } },
      min_years: { type: 'number' },
      max_years: { type: 'number' },
      open_to_work: { type: 'string', enum: ['remote', 'hybrid', 'on-site'] },
    },
  },
}];

const list = (v: any): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]/) : [])
    .map((x: any) => String(x).trim()).filter(Boolean).slice(0, 15);
const num = (v: any): number | undefined => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? undefined : Math.max(0, Math.round(Number(v))));

const STOP = new Set(['the', 'and', 'with', 'for', 'who', 'that', 'has', 'have', 'looking', 'need', 'want', 'find', 'candidate', 'candidates', 'years', 'year', 'experience', 'in', 'a', 'an', 'of', 'to', 'is', 'are', 'or', 'on', 'at', 'good', 'strong', 'senior', 'junior']);

// Used when no AI key is set or the model fails: treat the words as skills/keywords.
function basicCriteria(q: string) {
  const words = Array.from(new Set(q.toLowerCase().split(/[^a-z0-9+#.\-]+/).filter((w) => w.length > 2 && !STOP.has(w)))).slice(0, 10);
  const yrs = q.match(/(\d+)\s*\+?\s*(?:years|yrs)/i);
  return { skills: words, keywords: words, min_years: yrs ? Number(yrs[1]) : undefined };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', ['POST']); return res.status(405).end('Method Not Allowed'); }
  const ctx = await requireRecruiter(req, res);
  if (!ctx) return;

  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 1500) : '';
  if (query.length < 3) return res.status(400).json({ error: 'Describe who you are looking for.' });

  if (!(await enforceRateLimit(ctx.admin, res, { action: 'smart-search', userId: ctx.user.id, max: 60, windowSeconds: 3600 }))) return;
  const provider = resolveProvider();
  if (provider) {
    try {
      const step = await new Conversation(provider, SYSTEM, TOOLS, query).step();
      const input = step.ok ? step.toolCalls[0]?.input : null;
      if (input) {
        const criteria = {
          skills: list(input.skills), keywords: list(input.keywords), locations: list(input.locations), languages: list(input.languages),
          min_years: num(input.min_years), max_years: num(input.max_years),
          open_to_work: ['remote', 'hybrid', 'on-site'].includes(input.open_to_work) ? input.open_to_work : undefined,
        };
        return res.status(200).json({ criteria, parsedBy: 'ai', model: step.model });
      }
    } catch (e: any) {
      console.error('[smart-search] model failed', e?.message);
    }
  }
  return res.status(200).json({
    criteria: basicCriteria(query), parsedBy: 'basic',
    note: provider ? 'The AI could not read the request, so words were matched directly.' : 'No AI key is configured, so words were matched directly.',
  });
}
