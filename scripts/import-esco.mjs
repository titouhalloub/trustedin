// Adds the full ESCO skill list (about 13,900 skills, version 1.2.1) in every language ESCO has (28).
// 1. Download the CSV files from https://esco.ec.europa.eu/en/use-esco/download (classification, one download per language).
// 2. Put skills_en.csv, one skills_xx.csv for each other language you want, and broaderRelationsSkillPillar_en.csv in one folder.
// 3. node scripts/import-esco.mjs <folder>            shows what would change
//    node scripts/import-esco.mjs <folder> --write    saves it. Safe to run again.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { admin, every, ok, readCsv } from './lib.mjs';

const folder = process.argv[2]; const write = process.argv.includes('--write');
if (!folder || !existsSync(join(folder, 'skills_en.csv'))) { console.error('Usage: node scripts/import-esco.mjs <folder with skills_en.csv> [--write]'); process.exit(1); }
const db = admin(); const same = (text) => text.trim().toLowerCase();
const labels = new Map(); const kinds = new Map(); const languages = ['en', ...readdirSync(folder).map((file) => file.match(/^skills_([a-z]{2})\.csv$/)?.[1]).filter((lang) => lang && lang !== 'en')];
for (const lang of languages) {
  const file = join(folder, `skills_${lang}.csv`);
  for (const row of readCsv(file)) {
    if (!row.conceptUri || !row.preferredLabel || (row.status && row.status !== 'released')) continue;
    if (lang === 'en') kinds.set(row.conceptUri, row.skillType === 'knowledge' ? 'knowledge' : 'skill');
    if (!kinds.has(row.conceptUri)) continue;
    const names = [...new Map([row.preferredLabel, ...(row.altLabels || '').split('\n')].map((name) => name.trim().slice(0, 200)).filter(Boolean).map((name) => [same(name), name])).values()];
    labels.set(row.conceptUri, [...(labels.get(row.conceptUri) || []), ...names.map((label, i) => ({ lang, label, preferred: i === 0 }))]);
  }
}
const nodes = await every(() => db.from('skill_nodes').select('id, slug, esco_uri, status').order('id'));
const known = new Map(nodes.filter((node) => node.esco_uri).map((node) => [node.esco_uri, node.id]));
// The starter skills keep their place: an ESCO skill with the same English name is joined to them.
const free = new Set(nodes.filter((node) => !node.esco_uri && node.status === 'active').map((node) => node.id));
const starter = new Map((await every(() => db.from('skill_labels').select('skill_id, label').eq('lang', 'en').order('id'))).filter((row) => free.has(row.skill_id)).map((row) => [same(row.label), row.skill_id]));
const joined = []; const fresh = [];
for (const [uri, names] of labels) {
  if (known.has(uri)) continue;
  const match = starter.get(same(names.find((name) => name.lang === 'en' && name.preferred).label));
  if (match && free.has(match)) { free.delete(match); joined.push([uri, match]); } else fresh.push({ slug: `esco-${uri.split('/').pop()}`, kind: kinds.get(uri), esco_uri: uri });
}
console.log(`${labels.size} ESCO skills read. ${known.size} already here, ${joined.length} join a starter skill, ${fresh.length} are new. Languages: ${languages.join(', ')}.`);
if (write) await save(); else console.log('Nothing was saved. Add --write to save.');

async function save() {
  const parts = (list, size = 500) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
  for (const [uri, id] of joined) { await ok(db.from('skill_nodes').update({ esco_uri: uri }).eq('id', id)); known.set(uri, id); }
  for (const part of parts(fresh)) for (const row of await ok(db.from('skill_nodes').upsert(part, { onConflict: 'slug' }).select('id, esco_uri'))) known.set(row.esco_uri, row.id);
  const own = new Set((await every(() => db.from('skill_labels').select('id, skill_id, lang').eq('preferred', true).order('id'))).map((row) => `${row.skill_id} ${row.lang}`));
  const names = [...labels].flatMap(([uri, list]) => list.map((row) => ({ skill_id: known.get(uri), lang: row.lang, label: row.label, preferred: row.preferred && !own.has(`${known.get(uri)} ${row.lang}`) })));
  let done = 0;
  for (const part of parts(names)) { await ok(db.from('skill_labels').upsert(part, { onConflict: 'skill_id,lang,label', ignoreDuplicates: true })); done += part.length; process.stdout.write(`\r${done} of ${names.length} names`); }
  console.log('');
  const relations = join(folder, 'broaderRelationsSkillPillar_en.csv');
  if (existsSync(relations)) {
    const edges = [...new Map(readCsv(relations).filter((row) => known.has(row.conceptUri) && known.has(row.broaderUri) && known.get(row.conceptUri) !== known.get(row.broaderUri)).map((row) => [`${row.conceptUri} ${row.broaderUri}`, { from_id: known.get(row.conceptUri), to_id: known.get(row.broaderUri), kind: 'broader', weight: 0.5 }])).values()];
    for (const part of parts(edges)) await ok(db.from('skill_edges').upsert(part, { onConflict: 'from_id,to_id,kind', ignoreDuplicates: true }));
    console.log(`${edges.length} links between skills.`);
  }
  console.log('Saved.');
}
