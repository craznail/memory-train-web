/**
 * 错题本 (#16) end-to-end check + 390px screenshots, against `dist/` (run `npm run build` first).
 *   npx tsx --import ./scripts/test-asset-hooks.mjs scripts/e2e-wrongbook.mts <outDir>
 * Env: CHROME=/usr/bin/google-chrome (optional executablePath). No network, no keys.
 * Audio is stubbed so playback "ends" in 300ms. The device clock is moved with page.clock to prove
 * the one-count-per-day rule across real page loads.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PAPERS, TEST_PAPERS } from '../src/data/papers';

const DIST = path.resolve('dist');
const OUT = path.resolve(process.argv[2] || '/tmp/wrongbook-shots');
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
  window.Audio = function FakeAudio() {
    var l = {};
    this.duration = 1; this.currentTime = 0;
    this.addEventListener = function (t, f) { (l[t] = l[t] || []).push(f); };
    this.load = function () { setTimeout(function () { (l.canplaythrough || []).forEach(function (f) { f(); }); }, 20); };
    this.play = function () { setTimeout(function () { (l.ended || []).forEach(function (f) { f(); }); }, 300); return Promise.resolve(); };
    this.pause = function () {};
  };
`);
const log: string[] = [];
page.on('pageerror', (e) => { log.push(`pageerror: ${e.message}`); });

const at = (iso: string) => page.clock.setFixedTime(new Date(iso));
const go = async (route: string) => { await page.goto(`${APP}/#${route}`); await page.reload(); await page.waitForTimeout(250); };
const shot = async (name: string) => { await page.waitForTimeout(700); return page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); };
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('memory-train-wrong-book') || '{"items":[]}').items as { questionId: string; streak: number; source: string; lastCorrectDay: string | null }[]);
const body = () => page.locator('body').innerText();

const passInterference = async (sel: string) => {
  await page.waitForSelector(`[data-testid="interference"], ${sel}`, { timeout: 8000 });
  if (await page.locator('[data-testid="interference"]').count()) {
    await page.locator('.intf-input').fill('0');
    await page.keyboard.press('Enter');
    await page.waitForSelector(sel);
  }
};

const assertPlayedReplay = async (label: string) => {
  const card = page.locator('[data-testid="play-card"]');
  assert.equal(await card.getAttribute('data-state'), 'played', `${label}: play card should stay played`);
  const btn = card.locator('.v2-play-btn');
  assert.equal(await btn.getAttribute('data-kind'), 'replay', `${label}: should use the #19 orange replay button`);
  assert.equal(await btn.getAttribute('aria-label'), '再听一遍');
  assert.equal(await card.locator('.v2-replay-btn').count(), 0, `${label}: no capsule beside the button`);
  assert.match(await card.innerText(), /没听清可以再听一遍/);
  assert.doesNotMatch(await card.innerText(), /请集中注意力/);
};
const playOnce = async () => {
  const replay = page.getByRole('button', { name: '再听一遍' });
  if (await replay.count()) { /* already played */ return; }
  await page.getByRole('button', { name: '播放听力材料' }).click();
  await replay.waitFor();
};
const wrongChoice = (qs: { answer: string; choices?: string[] }) => qs.choices!.find((c) => c !== qs.answer)!;

// ---------- Day 1 ----------
await at('2026-12-04T10:00:00+08:00');
await page.goto(`${APP}/#/`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('coachEnabled', '0'); });

// 测听力: Q1 wrong, rest right. Nothing about correctness may appear.
const tp = TEST_PAPERS[0];
await go('/test?p=0');
await page.getByRole('button', { name: '播放听力材料' }).click();
await page.waitForSelector('[data-testid="interference"], .v2-q-title', { timeout: 8000 });
if (await page.locator('[data-testid="interference"]').count()) {
  await page.locator('.intf-input').fill('0');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.v2-q-title');
}
for (let i = 0; i < tp.questions.length; i++) {
  const q = tp.questions[i];
  await page.getByRole('radio', { name: new RegExp(i === 0 ? wrongChoice(q) : q.answer) }).first().click();
  const t = await body();
  assert.doesNotMatch(t, /正确答案|答对|答错|错题/, 'test never reveals correctness');
  await page.locator('button.btn-cta').click();
  await page.waitForTimeout(80);
}
await page.waitForURL(/test\/result/);
let items = await store();
assert.equal(items.length, 1);
assert.equal(items[0].questionId, tp.questions[0].id);
assert.equal(items[0].source, 'test');
log.push('PASS 测听力: only the wrong question entered the book, nothing revealed');

// 练听力: two wrong, rest right (easy paper e1)
const pp = PAPERS.find((p) => p.id === 'paper-e1')!;
await go('/practice?level=easy&paper=paper-e1');
await page.getByRole('button', { name: '播放听力材料' }).click();
await passInterference('.option-btn');
for (let i = 0; i < pp.questions.length; i++) {
  const q = pp.questions[i];
  await page.locator('.option-btn', { hasText: i < 2 ? wrongChoice(q) : q.answer }).first().click();
  await page.getByRole('button', { name: /下一题|完成本轮/ }).click(); // reveal
  await page.getByRole('button', { name: /下一题|完成本轮/ }).click(); // next
  await page.waitForTimeout(60);
}
await page.waitForURL(/practice\/end/);
items = await store();
assert.equal(items.length, 3);
assert.deepEqual(items.map((i) => i.source).sort(), ['practice', 'practice', 'test']);
log.push('PASS 练听力: wrong answers entered at reveal time, source=practice');

await go('/');
await shot('07-entry-home');
assert.match(await body(), /3\s*题待复习/);
await go('/report');
await shot('08-entry-report');
assert.match(await body(), /错题本/);
await go('/wrongbook');
await shot('01-list');
const listText = await body();
assert.match(listText, /答对 0\/2/);
log.push('PASS list renders groups with 答对 0/2');

// ---------- replay: 再听一遍 keeps the selection ----------
const target = pp.questions[0];
await go(`/wrongbook?q=${target.id}`);
await page.getByRole('button', { name: '播放听力材料' }).click();
await page.getByRole('button', { name: '再听一遍' }).waitFor();
await page.getByRole('radio', { name: new RegExp(target.answer) }).click();
await shot('02-replay-answering');
await page.getByRole('button', { name: '再听一遍' }).click();
await page.getByRole('button', { name: '再听一遍' }).waitFor();
assert.equal(await page.getByRole('radio', { name: new RegExp(target.answer) }).getAttribute('aria-checked'), 'true');
assert.equal((await store()).length, 3, 'replaying audio is not an answer');
log.push('PASS 再听一遍 keeps selected answer and does not count as an answer');

await page.getByRole('button', { name: '提交答案' }).click();
await page.waitForSelector('[data-testid="wrongbook-feedback"]');
assert.equal(await page.getAttribute('[data-testid="wrongbook-feedback"]', 'data-event'), 'counted');
assert.match(await body(), /答对 1\/2/);
assert.match(await body(), /已答对 1 次，明天再来一次/);
assert.doesNotMatch(await page.locator('.wb-info').innerText(), /明天再来一次/, 'hint lives in the feedback bar, not the narrow info card');
await assertPlayedReplay('03');
await shot('03-feedback-correct-1');
assert.equal((await store()).find((i) => i.questionId === target.id)!.streak, 1);

// same day again → does not count
await go(`/wrongbook?q=${target.id}`);
await page.getByRole('radio', { name: new RegExp(target.answer) }).click();
await page.getByRole('button', { name: '提交答案' }).click();
await page.waitForSelector('[data-testid="wrongbook-feedback"]');
assert.equal(await page.getAttribute('[data-testid="wrongbook-feedback"]', 'data-event'), 'duplicate-today');
assert.equal((await store()).find((i) => i.questionId === target.id)!.streak, 1);
await assertPlayedReplay('same-day resubmit without pressing play');
log.push('PASS same-day second correct counts once');

// wrong answer on another item → reset/stay
const other = pp.questions[1];
await go(`/wrongbook?q=${other.id}`);
await playOnce();
await page.getByRole('radio', { name: new RegExp(wrongChoice(other)) }).click();
await page.getByRole('button', { name: '提交答案' }).click();
await page.waitForSelector('[data-testid="wrongbook-feedback"]');
assert.equal(await page.getAttribute('[data-testid="wrongbook-feedback"]', 'data-event'), 'reset');
assert.match(await body(), /需连续答对 2 次，明天从 0\/2 再来/);
assert.match(await page.locator('.wb-info').innerText(), /答对 0\/2/);
await assertPlayedReplay('05');
await shot('05-feedback-wrong');

// ---------- Day 2: second correct removes ----------
await at('2026-12-05T09:00:00+08:00');
await go(`/wrongbook?q=${target.id}`);
await playOnce();
await page.getByRole('radio', { name: new RegExp(target.answer) }).click();
await page.getByRole('button', { name: '提交答案' }).click();
await page.waitForSelector('[data-testid="wrongbook-feedback"]');
assert.equal(await page.getAttribute('[data-testid="wrongbook-feedback"]', 'data-event'), 'mastered');
assert.match(await body(), /连续答对 2 次！/);
assert.match(await body(), /已移出错题本，还剩 2 题/);
await assertPlayedReplay('04');
await shot('04-feedback-removed');
assert.equal((await store()).some((i) => i.questionId === target.id), false);
log.push('PASS next-day second correct removes the question (toast shows remaining)');

// re-entry after mastery via practice wrong answer
await go('/practice?level=easy&paper=paper-e1');
await page.getByRole('button', { name: '播放听力材料' }).click();
await passInterference('.option-btn');
await page.locator('.option-btn', { hasText: wrongChoice(target) }).first().click();
await page.getByRole('button', { name: /下一题/ }).click();
const re = (await store()).find((i) => i.questionId === target.id)!;
assert.equal(re.streak, 0);
log.push('PASS mastered question re-enters at 0/2 after a later wrong answer');

// ---------- category replay + empty ----------
await go(`/wrongbook?cat=${encodeURIComponent(target.category)}`);
await shot('02b-replay-category');
await page.evaluate(() => localStorage.removeItem('memory-train-wrong-book'));
await go('/wrongbook');
await shot('06-empty');
assert.match(await body(), /还没有错题，继续保持/);
await go('/');
await shot('09-entry-home-zero');
// reduced motion toast check is CSS-only; overflow check
for (const r of ['/', '/report', '/wrongbook']) {
  await go(r);
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(w[0] <= w[1], `no horizontal scroll on ${r}`);
}
log.push('PASS no horizontal scroll at 390px on home/report/wrongbook');
console.log(log.join('\n'));
await browser.close();
server.close();
