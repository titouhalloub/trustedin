import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

/** Reads a CSV file with quoted fields, including line breaks inside quotes. */
export function readCsv(file) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); const rows = [[]]; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') quoted = false; else field += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(field); field = ''; }
    else if (c === '\n') { rows.at(-1).push(field.replace(/\r$/, '')); field = ''; rows.push([]); }
    else field += c;
  }
  if (field || rows.at(-1).length) rows.at(-1).push(field);
  const [head, ...body] = rows.filter((row) => row.length > 1);
  return body.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? ''])));
}
/** Server access. The two values come from the environment and are never printed. */
export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.'); process.exit(1); }
  return createClient(url, key, { auth: { persistSession: false } });
}
export async function ok(promise) { const { data, error } = await promise; if (error) throw new Error(`${error.code || ''} ${error.message}`); return data; }
/** All rows of a query, 1000 at a time. */
export async function every(make) { const out = []; for (let from = 0; ; from += 1000) { const part = await ok(make().range(from, from + 999)); out.push(...part); if (part.length < 1000) return out; } }
