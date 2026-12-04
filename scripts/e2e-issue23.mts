/**
 * #23 390×844 @2x shots: practice 难度→选卷→播放卡 at each level, plus 能力报告 entry copy.
 * Run after `npm run build`.
 *   CHROME=/usr/bin/google-chrome npx tsx --import ./scripts/test-asset-hooks.mjs scripts/e2e-issue23.mts <outDir>
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const DIST = path.resolve('dist');
const OUT = path.resolve(process.argv[2] || '/tmp/issue23-shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
};
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
  const f = path.join(DIST, p === '/' ? 'index.html' : p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const APP = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
});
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

const assertOrder = async (level: string) => {
  const sw = page.locator('[data-testid="level-switch"]');
  const chips = page.locator('[data-testid="paper-chips"]');
  const play = page.locator('[data-testid="play-card"]');
  await sw.waitFor();
  await chips.waitFor();
  await play.waitFor();
  const [a, b, c] = await Promise.all([sw.boundingBox(), chips.boundingBox(), play.boundingBox()]);
  assert.ok(a && b && c, level);
  assert.ok(a!.y < b!.y && b!.y < c!.y, `${level} expected 难度 → 选卷 → 播放卡, got ${a!.y} ${b!.y} ${c!.y}`);
};

await go('/practice?level=easy');
await assertOrder('easy');
assert.match(await page.locator('.session-status-bar').innerHTML(), /skipped/);
assert.match(await page.locator('body').innerText(), /第 1 套 · 借书/);
await shot('A1-practice-easy');

await go('/practice?level=medium');
await assertOrder('medium');
assert.doesNotMatch(await page.locator('.session-status-bar').innerHTML(), /session-step skipped/);
assert.match(await page.locator('body').innerText(), /第 1 套 · 周末安排/);
await shot('A2-practice-medium');

await go('/practice?level=hard');
await assertOrder('hard');
assert.match(await page.locator('body').innerText(), /第 1 套 · 运动会/);
await shot('A3-practice-hard');

await go('/report');
const entry = page.locator('[data-testid="records-entry"], .records-entry, body');
await page.waitForTimeout(200);
const reportText = await page.locator('body').innerText();
assert.match(reportText, /完成今日训练（3 轮）/);
await shot('A4-report-entry-3-rounds');

await browser.close();
server.close();
console.log('e2e-issue23 ok', OUT);
