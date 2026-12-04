/**
 * #17 390px @2x screenshots of practice (easy/medium/hard) and test pickers.
 * Run after `npm run build`.
 *   CHROME=/usr/bin/google-chrome npx tsx --import ./scripts/test-asset-hooks.mjs scripts/e2e-issue17.mts <outDir>
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const DIST = path.resolve('dist');
const OUT = path.resolve(process.argv[2] || '/tmp/issue17-shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
  const f = path.join(DIST, p === '/' ? 'index.html' : p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const APP = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));

const go = async (route: string) => {
  await page.goto(`${APP}/#${route}`);
  await page.evaluate(() => localStorage.setItem('coachEnabled', '0'));
  await page.reload();
  await page.waitForTimeout(400);
};
const shot = async (name: string) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log('shot', name);
};

const assertChipGrid = async (label: string) => {
  const chips = page.locator('.paper-chips');
  await chips.waitFor();
  const box = await chips.evaluate((el) => {
    const s = getComputedStyle(el);
    const kids = [...el.querySelectorAll('.paper-chip')].map((k) => (k as HTMLElement).getBoundingClientRect());
    const rows = new Map<number, number>();
    for (const r of kids) {
      const y = Math.round(r.top);
      rows.set(y, (rows.get(y) || 0) + 1);
    }
    return {
      count: kids.length,
      cols: (s.gridTemplateColumns.match(/px/g) || []).length,
      rows: [...rows.values()],
      labels: [...el.querySelectorAll('.paper-chip')].map((k) => (k as HTMLElement).innerText.trim()),
    };
  });
  assert.equal(box.count, 6, `${label}: 6 chips`);
  assert.equal(box.cols, 3, `${label}: 3 columns (${box.cols})`);
  assert.deepEqual(box.rows, [3, 3], `${label}: 2 rows of 3, got ${box.rows}`);
  assert.deepEqual(box.labels, ['第 1 套', '第 2 套', '第 3 套', '第 4 套', '第 5 套', '第 6 套'], label);
  console.log('PASS', label, box);
};

await go('/practice?level=easy');
await page.waitForSelector('[data-testid="paper-chips"]');
await assertChipGrid('practice easy');
await shot('practice-easy-picker');

await go('/practice?level=medium');
await page.waitForSelector('[data-testid="paper-chips"]');
await assertChipGrid('practice medium');
await shot('practice-medium-picker');

await go('/practice?level=hard');
await page.waitForSelector('[data-testid="paper-chips"]');
await assertChipGrid('practice hard');
await shot('practice-hard-picker');

await go('/test?p=0');
await page.waitForSelector('.paper-chips');
await assertChipGrid('test medium');
await shot('test-medium-picker');

await browser.close();
server.close();
console.log('all shots in', OUT);
