import fs from 'fs';
import path from 'path';

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
});

// match_results and stage_movers also link jobs to people. A join from jobs to profiles that does
// not name its link is refused by the database, which took the Jobs page down on 2026-12-29.
test('every join from jobs to profiles names its link', () => {
  const root = path.join(__dirname, '..', '..');
  const unnamed = ['pages', 'lib', 'components', 'hooks', 'contexts']
    .flatMap(dir => files(path.join(root, dir)))
    .filter(file => file !== __filename)
    .filter(file => [...fs.readFileSync(file, 'utf8').matchAll(/\.from\(\s*['"`]jobs['"`]\s*\)\s*\.select\(\s*(['"`])([\s\S]*?)\1/g)]
      .some(match => /\bprofiles\s*(!inner\s*)?\(/.test(match[2])));
  expect(unnamed.map(file => path.relative(root, file))).toEqual([]);
});

// The Jobs page keeps its join in a constant, which the search above cannot see.
test('the job list names its link to the recruiter', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'pages', 'api', 'jobs.ts'), 'utf8');
  expect(source).toContain('profiles!jobs_recruiter_id_fkey(');
  expect(source).not.toMatch(/\bprofiles\s*\(/);
});
