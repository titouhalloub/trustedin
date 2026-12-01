import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

await build({ entryPoints: ['entry.js'], bundle: true, format: 'esm', platform: 'browser', outfile: 'out/bundle.js', logLevel: 'error' });
const min = await build({ entryPoints: ['entry.js'], bundle: true, format: 'esm', platform: 'browser', minify: true, write: false, logLevel: 'error' });
console.log('bundle KB:', Math.round(statSync('out/bundle.js').size / 1024), 'minified:', Math.round(min.outputFiles[0].contents.length / 1024), 'gzipped:', Math.round(gzipSync(min.outputFiles[0].contents).length / 1024));
const server = createServer((req, res) => {
  const js = req.url === '/bundle.js';
  res.setHeader('content-type', js ? 'text/javascript' : 'text/html');
  res.end(js ? readFileSync('out/bundle.js') : '<script type="module" src="/bundle.js"></script>');
}).listen(0);
const browser = await chromium.launch();
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`http://localhost:${server.address().port}`);
await page.waitForFunction(() => window.runSpike);
try {
  console.log(JSON.stringify(await page.evaluate(() => window.runSpike()), null, 1));
} catch (e) {
  console.log('FAILED:', e.message.slice(0, 900));
  console.log(await page.evaluate(() => JSON.stringify({ ...window.out, unimplemented: [...new Set(window.relayDebug?.unimplemented)] })));
}
if (logs.length) console.log('page errors:', logs.slice(0, 3));
await browser.close(); server.close();
