/**
 * #19 390px @2x screenshots + checks. Run after `npm run build`.
 *   CHROME=/usr/bin/google-chrome npx tsx --import ./scripts/test-asset-hooks.mjs scripts/e2e-issue19.mts <outDir>
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const DIST = path.resolve('dist');
const OUT = path.resolve(process.argv[2] || '/tmp/issue19-shots');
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
await page.addInitScript(`
  window.__audioEnded = [];
  window.Audio = function FakeAudio() {
    var self = this, l = {};
    this.duration = 30; this.currentTime = 0;
    this.addEventListener = function (t, f) { (l[t] = l[t] || []).push(f); };
    this.load = function () { setTimeout(function () { (l.canplaythrough || []).forEach(function (f) { f(); }); }, 20); };
    this.play = function () {
      window.__endAudio = function () { (l.ended || []).forEach(function (f) { f(); }); };
      return Promise.resolve();
    };
    this.pause = function () {};
    this.src = '';
  };
`);
page.on('pageerror', (e) => console.log('pageerror', e.message));

const go = async (route: string) => {
  await page.goto(`${APP}/#${route}`);
  await page.evaluate(() => localStorage.setItem('coachEnabled', '0'));
  await page.reload();
  await page.waitForTimeout(300);
};
const shot = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
};
const endAudio = async () => {
  await page.waitForFunction(() => typeof (window as unknown as { __endAudio?: () => void }).__endAudio === 'function', { timeout: 5000 });
  await page.evaluate(() => { (window as unknown as { __endAudio?: () => void }).__endAudio?.(); });
};

const log: string[] = [];

// ---- 1 & 2 & 3: practice ----
await go('/practice?level=medium&paper=paper-c');
await shot('practice-ready');
assert.doesNotMatch(await page.locator('[data-testid="level-switch"]').innerHTML(), /is-locked|level-lock/);

await page.getByRole('button', { name: '播放听力材料' }).click();
await page.waitForSelector('[data-testid="level-switch"].is-locked, .level-switch.is-locked');
await shot('practice-playing-locked');
const locked = page.locator('[data-testid="level-switch"]');
assert.match(await locked.getAttribute('class') || '', /is-locked/);
assert.ok(await locked.locator('.level-lock').count() > 0, 'lock icon on active segment');
const activeColor = await locked.locator('.level-seg.is-active').evaluate((el) => {
  const s = getComputedStyle(el);
  return { bg: s.backgroundColor, color: s.color };
});
// #FEE6C8 = rgb(254, 230, 200); #2B1A12 = rgb(43, 26, 18)
assert.match(activeColor.bg, /254,\s*230,\s*200/);
assert.match(activeColor.color, /43,\s*26,\s*18/);
log.push('PASS locked switch: light orange bg, dark brown text, lock icon');

await endAudio();
await page.waitForSelector('[data-testid="interference"], .option-btn', { timeout: 8000 });
if (await page.locator('[data-testid="interference"]').count()) {
  await page.locator('.intf-input').fill('0');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.option-btn');
}
await page.waitForSelector('[data-testid="play-card"]');
const playBtn = page.locator('[data-testid="play-card"] .v2-play-btn');
assert.equal(await playBtn.getAttribute('data-kind'), 'replay');
assert.equal(await playBtn.getAttribute('aria-label'), '再听一遍');
assert.equal(await page.locator('.v2-replay-btn').count(), 0);
const btnBg = await playBtn.evaluate((el) => getComputedStyle(el).backgroundImage + getComputedStyle(el).backgroundColor);
assert.doesNotMatch(btnBg, /205,\s*187,\s*174|#CDBBAE/i, 'button is not the grey circle');
for (const L of 'ABCD') {
  assert.ok(await page.locator('.option-btn .letter', { hasText: L }).count() > 0, `letter ${L}`);
}
await page.locator('.option-btn').nth(2).click(); // select C
await shot('practice-answering-replay');
log.push('PASS answering: orange replay button, no capsule, ABCD badges');

// ---- 5: test chips, 3 per row ----
await go('/test?p=0');
const chips = page.locator('.paper-chips');
const box = await chips.evaluate((el) => {
  const s = getComputedStyle(el);
  const kids = [...el.querySelectorAll('.paper-chip')].map((k) => (k as HTMLElement).getBoundingClientRect());
  const rows = new Map<number, number>();
  for (const r of kids) {
    const y = Math.round(r.top);
    rows.set(y, (rows.get(y) || 0) + 1);
  }
  return { cols: s.gridTemplateColumns, rows: [...rows.values()] };
});
assert.ok((box.cols.match(/px/g) || []).length === 3, 'grid has 3 columns: ' + box.cols);
assert.deepEqual(box.rows, [3, 3], `expected 2 rows of 3, got ${box.rows}`);
await shot('test-chips');
log.push('PASS test chips: 2 rows of 3');

// ---- 4: teach compare flat (same answers both passes) ----
await go('/teach/chunking');
await page.getByRole('button', { name: '播放听力材料' }).click();
await endAudio();
await page.waitForSelector('.option-btn', { timeout: 8000 });
const answerPass = async () => {
  const n = await page.locator('.option-btn').count();
  // always pick the first option, both passes → flat
  while (await page.locator('.option-btn').count()) {
    await page.locator('.option-btn').first().click();
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click(); // reveal
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click(); // next / finish
    await page.waitForTimeout(80);
    if (await page.locator('[data-testid="compare"], button:has-text("下一步")').count()) break;
  }
  void n;
};
await answerPass();
await page.getByRole('button', { name: '下一步' }).click();
await page.getByRole('button', { name: /再次播放/ }).click();
await endAudio();
await page.waitForSelector('.option-btn', { timeout: 8000 });
await answerPass();
await page.waitForSelector('[data-testid="compare"][data-case="flat"]');
const imgs = page.locator('[data-testid="compare"] img');
assert.equal(await imgs.count(), 2);
const fits = await imgs.evaluateAll((els) => els.map((e) => getComputedStyle(e).objectFit));
assert.deepEqual(fits, ['contain', 'contain']);
const sizes = await imgs.evaluateAll((els) => els.map((e) => ({ w: (e as HTMLElement).getBoundingClientRect().width, h: (e as HTMLElement).getBoundingClientRect().height })));
assert.ok(Math.abs(sizes[0].h - sizes[1].h) < 1, `heights ${sizes[0].h} vs ${sizes[1].h}`);
assert.equal(await page.locator('.cmp-col.after.calm').count(), 0);
await shot('teach-compare-flat');
log.push('PASS compare flat: two cutout elephants, same height, contain');

console.log(log.join('\n'));
await browser.close();
server.close();
