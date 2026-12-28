// Measures how often a name typed by a person finds the right skill, in each language.
// node scripts/check-skill-names.mjs [pairs.csv]     columns: lang,typed,skill (the skill's slug)
// The sample file is only a start. Use at least 200 real searches in French and Arabic before relying on the result.
import { admin, ok, readCsv } from './lib.mjs';

const pairs = readCsv(process.argv[2] || new URL('./skill-names.sample.csv', import.meta.url)); const db = admin(); const score = {}; const wrong = [];
const slug = new Map();
for (const pair of pairs) {
  const id = await ok(db.rpc('resolve_skill', { p_name: pair.typed }));
  if (id && !slug.has(id)) slug.set(id, (await ok(db.from('skill_nodes').select('slug').eq('id', id).single())).slug);
  const right = !!id && slug.get(id) === pair.skill; const line = (score[pair.lang] ??= { right: 0, all: 0 });
  line.all += 1; if (right) line.right += 1; else wrong.push(`${pair.lang}  ${pair.typed}  wanted ${pair.skill}, found ${id ? slug.get(id) : 'nothing'}`);
}
for (const [lang, { right, all }] of Object.entries(score)) console.log(`${lang}: ${right} of ${all} right (${Math.round((100 * right) / all)}%)`);
if (wrong.length) console.log(`\nWrong or missing:\n${wrong.join('\n')}`);
process.exitCode = wrong.length > pairs.length * 0.1 ? 1 : 0;
