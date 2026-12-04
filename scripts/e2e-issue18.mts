/**
 * 学习记录 (#18) end-to-end check + 390px @2x screenshots, against `dist/` (run `npm run build` first).
 *   CHROME=/usr/bin/google-chrome npx tsx --import ./scripts/test-asset-hooks.mjs scripts/e2e-issue18.mts <outDir>
 * No network, no keys. Audio is stubbed. The device clock is moved with page.clock to prove the
 * date-advancing behaviour (streak grows, midnight rollover, a skipped day breaks it) across real page loads.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PAPERS, TEST_PAPERS } from '../src/data/papers';

const DIST = path.resolve('dist');
const OUT = path.resolve(process.argv[2] || '/tmp/issue18-shots');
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
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));

const at = (iso: string) => page.clock.setFixedTime(new Date(iso));
const go = async (route: string) => { await page.goto(`${APP}/#${route}`); await page.reload(); await page.waitForTimeout(250); };
const shot = async (name: string) => { await page.waitForTimeout(500); return page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); };
const body = () => page.locator('body').innerText();
const entry = () => page.locator('[data-testid="records-entry"]');
const entryState = async () => entry().getAttribute('data-state');
const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('memory-train-records') || 'null'));
const wrongChoice = (q: { answer: string; choices?: string[] }) => q.choices!.find((c) => c !== q.answer)!;

const passInterference = async (sel: string) => {
  await page.waitForSelector(`[data-testid="interference"], ${sel}`, { timeout: 8000 });
  if (await page.locator('[data-testid="interference"]').count()) {
    await page.locator('.intf-input').fill('0');
    await page.keyboard.press('Enter');
    await page.waitForSelector(sel);
  }
};
/** Practice a whole paper. `wrong` = how many of the first questions to answer wrongly. */
async function practiceSet(paperId: string, wrong: number, stopAfter?: number) {
  const p = PAPERS.find((x) => x.id === paperId)!;
  await go(`/practice?level=${p.level}&paper=${paperId}`);
  await page.getByRole('button', { name: '播放听力材料' }).click();
  await passInterference('.option-btn');
  const n = stopAfter ?? p.questions.length;
  for (let i = 0; i < n; i++) {
    const q = p.questions[i];
    await page.locator('.option-btn', { hasText: i < wrong ? wrongChoice(q) : q.answer }).first().click();
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click();
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click();
    await page.waitForTimeout(60);
  }
  if (stopAfter === undefined) await page.waitForURL(/practice\/end/);
}
async function replay(qid: string, correct = true) {
  const target = PAPERS.flatMap((p) => p.questions).find((q) => q.id === qid)!;
  await go(`/wrongbook?q=${qid}`);
  const play = page.getByRole('button', { name: '播放听力材料' });
  if (await play.count()) { await play.click(); await page.getByRole('button', { name: '再听一遍' }).waitFor(); }
  await page.getByRole('radio', { name: new RegExp(correct ? target.answer : wrongChoice(target)) }).click();
  await page.getByRole('button', { name: '提交答案' }).click();
  await page.waitForSelector('[data-testid="wrongbook-feedback"]');
}
/** True when every character of `word` shares the same line inside `root`. */
const wordStaysTogether = async (root: ReturnType<typeof page.locator>, word: string) =>
  root.evaluate((el, w) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walk.nextNode())) {
      const text = node.textContent ?? '';
      const i = text.indexOf(w);
      if (i < 0) continue;
      const a = document.createRange();
      a.setStart(node, i);
      a.setEnd(node, i + 1);
      const b = document.createRange();
      b.setStart(node, i + w.length - 1);
      b.setEnd(node, i + w.length);
      return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 1.5;
    }
    return false;
  }, word);

const noOverflow = async (label: string) => {
  const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
  assert.ok(w.s <= w.c, `${label}: horizontal overflow ${w.s} > ${w.c}`);
};

// =============== A. real flows with a moving clock ===============
await at('2026-12-01T10:00:00+08:00');
await page.goto(`${APP}/#/`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('coachEnabled', '0'); });
await go('/');   // app start fixes the start day
assert.equal((await records()).since, '2026-12-01');

await go('/report');
assert.equal(await entryState(), 'empty');
await shot('A1-report-empty-entry');
await go('/records');
assert.ok(await page.locator('[data-testid="records-empty"]').count(), 'empty state with no data');
await shot('A2-records-empty-real');

// abandoned set: answered 2 questions then left → nothing counts
await practiceSet('paper-e1', 0, 2);
await go('/records');
assert.ok(await page.locator('[data-testid="records-empty"]').count(), 'an abandoned set does not count');
assert.equal(((await records()).days['2026-12-01']?.sets ?? 0), 0);
log.push('PASS abandoned set: no set, no check-in, still empty');

// finished set: 3 wrong, 2 right
await practiceSet('paper-e1', 3);
let rec = await records();
assert.deepEqual([rec.days['2026-12-01'].sets, rec.days['2026-12-01'].answered, rec.days['2026-12-01'].correct], [1, 5, 2]);
await go('/report');
assert.equal(await entryState(), 'done');
assert.match(await entry().innerText(), /连续打卡\s*1\s*天\s*·\s*今天已打卡/);
await shot('A3-report-done-day1');
await go('/records');
assert.match(await body(), /今天已打卡 · 已练 1 套/);
assert.match(await body(), /答对 2\/5 题/);
log.push('PASS finished set: 1 set, answered 5, correct 2, checked in (streak 1)');

// ---- midnight rollover: 23:59 still done, 00:01 next day → today open, yesterday streak alive ----
await at('2026-12-01T23:59:30+08:00');
await go('/report');
assert.equal(await entryState(), 'done');
await at('2026-12-02T00:00:30+08:00');
await go('/report');
assert.equal(await entryState(), 'todo');
assert.match(await entry().innerText(), /已连续\s*1\s*天\s*·\s*今天还没打卡/);
await shot('A4-report-todo-day2');
log.push('PASS midnight: 23:59 done → 00:00 next day "today not yet", yesterday streak kept');

// ---- Day 2: 错题本 replay 1/3, 2/3, 3/3 ----
await at('2026-12-02T09:00:00+08:00');
const wrongIds = PAPERS.find((p) => p.id === 'paper-e1')!.questions.slice(0, 3).map((q) => q.id);
await replay(wrongIds[0]);
await go('/report');
assert.equal(await entryState(), 'progress');
assert.match(await entry().innerText(), /错题本已复听\s*1\/3\s*题/);
await shot('A5-report-progress-1of3');
await go('/records');
assert.match(await page.locator('[data-testid="lr-banner"]').innerText(), /错题本已复听 1\/3 题/);
await shot('A6-records-progress-banner');
{
  const text = await body();
  assert.match(text, /近 7 天共\s*1\s*套/);
  assert.doesNotMatch(text, /还没开始记/);
  assert.match(text, /完成今日训练（3 轮）/);
  assert.match(text, /学习记录从这次更新开始/);
}
await replay(wrongIds[0]);                                    // same question again: still 1/3
assert.equal((await records()).days['2026-12-02'].review.length, 1, 'same question twice counts once');
await replay(wrongIds[1]);
await go('/report');
assert.match(await entry().innerText(), /错题本已复听\s*2\/3\s*题/);
assert.equal(await entryState(), 'progress');
await replay(wrongIds[2]);
await go('/report');
assert.equal(await entryState(), 'done');
assert.match(await entry().innerText(), /连续打卡\s*2\s*天/);
log.push('PASS 错题本 replay: 1/3 → 2/3 → 3/3 distinct questions checks in (streak 2); repeating a question does not count');

// ---- Day 3: one completed 测听力 ----
await at('2026-12-03T10:00:00+08:00');
await go('/report');
assert.equal(await entryState(), 'todo');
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
  await page.getByRole('radio', { name: new RegExp(tp.questions[i].answer) }).first().click();
  await page.locator('button.btn-cta').click();
  await page.waitForTimeout(80);
}
await page.waitForURL(/test\/result/);
await go('/report');
assert.equal(await entryState(), 'done');
assert.match(await entry().innerText(), /连续打卡\s*3\s*天/);
await shot('A7-report-done-day3-with-test');
log.push('PASS completed 测听力 checks in (streak 3)');

// ---- Day 4: nothing, evening still alive ----
await at('2026-12-04T21:00:00+08:00');
await go('/report');
assert.equal(await entryState(), 'todo');
assert.match(await entry().innerText(), /已连续\s*3\s*天/);
await shot('A8-report-todo-evening-day4');
await go('/records');
assert.ok(await wordStaysTogether(page.locator('[data-testid="lr-banner"] .lr-today'), '接上'), '接上 stays on one line');
assert.match(await page.locator('[data-testid="lr-banner"]').innerText(), /今天还没打卡[\s\S]*任一项都能接上/);
await shot('A8-records-todo-pill');

// ---- Day 5: a whole day skipped → broken; then 今日训练: 1–2 rounds do not count, 3 rounds do ----
await at('2026-12-05T09:00:00+08:00');
await go('/report');
assert.equal(await entryState(), 'zero');
await go('/records');
assert.match(await page.locator('[data-testid="lr-streak"]').innerText(), /^0/);
assert.match(await page.locator('[data-testid="lr-week"]').innerText(), /最长连续\s*3\s*天/);
assert.match(await page.locator('[data-testid="lr-week"]').innerText(), /累计打卡\s*3\s*天/);
assert.match(await body(), /连续打卡在这天中断/);
{
  const text = await body();
  assert.match(text, /近 7 天共\s*1\s*套/);
  assert.doesNotMatch(text, /还没开始记/);
  assert.match(text, /完成今日训练（3 轮）/);
  assert.ok(await wordStaysTogether(page.locator('[data-testid="lr-banner"] .lr-today'), '开始'), '开始 stays on one line');
}
await shot('A9-records-broken-day5');
log.push('PASS skipped day: streak 0, longest 3, total 3, row says 连续打卡在这天中断');

const finishDailyRound = async () => {
  await page.getByRole('button', { name: '播放听力材料' }).waitFor();
  await page.getByRole('button', { name: '播放听力材料' }).click();
  await passInterference('.option-btn');
  const paperId = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('memory-train-daily-'))!;
    const plan = JSON.parse(localStorage.getItem(k)!);
    const idx = plan.rounds.findIndex((r: { done: boolean }) => !r.done);
    return plan.rounds[idx].paperId as string;
  });
  const dp = PAPERS.find((p) => p.id === paperId)!;
  for (let i = 0; i < dp.questions.length; i++) {
    await page.locator('.option-btn', { hasText: dp.questions[i].answer }).first().click();
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click();
    await page.getByRole('button', { name: /下一题|完成本轮/ }).click();
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1200);
};

await go('/daily');
await finishDailyRound();
rec = await records();
assert.equal(rec.days['2026-12-05'], undefined, '1 finished daily round is not recorded');
await go('/report');
assert.equal(await entryState(), 'zero');
assert.doesNotMatch(await entry().innerText(), /今天已打卡/);
await shot('A10-daily-1-round-no-checkin');
log.push('PASS 今日训练 1 round: not a set, not a check-in');

await go('/daily');
await finishDailyRound();
rec = await records();
assert.equal(rec.days['2026-12-05'], undefined, '2 finished daily rounds are not recorded');
await go('/report');
assert.equal(await entryState(), 'zero');
await shot('A11-daily-2-rounds-no-checkin');
log.push('PASS 今日训练 2 rounds: still not a set, not a check-in');

await go('/daily');
await finishDailyRound();
rec = await records();
assert.equal(rec.days['2026-12-05'].sets, 1, 'all 3 rounds count as 1 set');
assert.equal(rec.days['2026-12-05'].dailyDone, true);
assert.ok(rec.days['2026-12-05'].answered > 0);
await go('/report');
assert.equal(await entryState(), 'done');
assert.match(await entry().innerText(), /连续打卡\s*1\s*天/);
await go('/records');
assert.match(await body(), /练听力 1 套/);
await shot('A12-daily-3-rounds-checked-in');
log.push('PASS 今日训练 3 rounds: checked in, set +1, dailyDone');
assert.deepEqual(errors, [], 'no page errors in real flows');

// =============== B. designed states (seeded, fixed "today" = 2026-12-04) ===============
const d = (o: Record<string, unknown>) => ({ sets: 0, answered: 0, correct: 0, dailyDone: false, tests: 0, review: [], ...o });
const sc = (overall: number, day: string) => ({ overall, auditory: overall, antiInterference: 80, weakPoints: ['人物', '时间'], date: `${day}T09:00:00+08:00`, paperId: 'paper-a',
  categoryStats: [['时间', 0], ['人物', 0], ['地点', 1], ['任务', 1], ['数字', 1]].map(([category, correct]) => ({ category, correct, total: 1 })), interferencePassed: true });
const seed = async (route: string, recs: unknown, tests: ReturnType<typeof sc>[] = [], wrongItems = 0) => {
  await page.goto(`${APP}/#/`);
  await page.evaluate(([r, t, w, pa]) => {
    localStorage.clear();
    localStorage.setItem('coachEnabled', '0');
    if (r) localStorage.setItem('memory-train-records', JSON.stringify(r));
    if ((t as unknown[]).length) localStorage.setItem('memory-train-score-history', JSON.stringify({ latest: (t as unknown[])[0], history: t }));
    if (w) {
      const qs = (pa as { id: string; questions: { id: string; category: string }[] }[]).flatMap((p) => p.questions.map((q) => ({ pid: p.id, ...q }))).slice(0, w as number);
      const items = qs.map((q, i) => ({ questionId: q.id, paperId: q.pid, category: q.category, source: 'practice', streak: 0, lastCorrectDay: null, lastWrongAt: 1 + i }));
      localStorage.setItem('memory-train-wrong-book', JSON.stringify({ v: 1, items }));
    }
  }, [recs, tests, wrongItems, PAPERS.slice(0, 2).map((p) => ({ id: p.id, questions: p.questions.map((q) => ({ id: q.id, category: q.category })) }))] as const);
  await go(route);
};
await at('2026-12-04T14:00:00+08:00');
const full = {
  v: 1, since: '2026-11-10',
  days: {
    '2026-11-18': d({ sets: 1, answered: 5, correct: 4 }), '2026-11-19': d({ sets: 2, answered: 10, correct: 8 }), '2026-11-20': d({ tests: 1 }),
    '2026-11-21': d({ sets: 1, answered: 5, correct: 5 }), '2026-11-22': d({ sets: 2, answered: 10, correct: 7 }), '2026-11-23': d({ sets: 1, answered: 5, correct: 4 }),
    '2026-11-24': d({ sets: 1, answered: 5, correct: 3 }), '2026-11-25': d({ review: ['a', 'b', 'c'] }), '2026-11-26': d({ sets: 2, answered: 10, correct: 9 }),
    '2026-11-28': d({ sets: 2, answered: 10, correct: 8, tests: 1 }),
    '2026-11-30': d({ sets: 3, answered: 15, correct: 12 }),
    '2026-12-01': d({ sets: 2, answered: 10, correct: 7, tests: 1 }),
    '2026-12-02': d({ sets: 1, answered: 5, correct: 4 }),
    '2026-12-03': d({ sets: 3, answered: 15, correct: 13 }),
    '2026-12-04': d({ sets: 2, answered: 10, correct: 9, tests: 1 }),
  },
};
const fullTests = [sc(72, '2026-12-04'), sc(68, '2026-12-01'), sc(64, '2026-11-28')];

// 01 能力报告入口 (entry below 错题本, above 去练习)
await seed('/report', full, fullTests, 7);
{
  const order = await page.evaluate(() => ['wrongbook-entry', 'records-entry'].map((id) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top).concat([...document.querySelectorAll('a')].find((a) => a.textContent?.includes('去练习'))!.getBoundingClientRect().top));
  assert.ok(order[0] < order[1] && order[1] < order[2], `order 错题本 < 学习记录 < 去练习: ${order}`);
}
await noOverflow('report');
await shot('01-entry-report');

// 02 entry states (one element shot each, plus the real card in context above)
const states: [string, unknown, ReturnType<typeof sc>[], RegExp][] = [
  ['done', full, fullTests, /连续打卡\s*5\s*天\s*·\s*今天已打卡/],
  ['todo', { ...full, days: { ...full.days, '2026-12-04': undefined } }, fullTests.slice(1), /已连续\s*4\s*天\s*·\s*今天还没打卡/],
  ['progress', { ...full, days: { ...full.days, '2026-12-04': d({ review: ['q1'] }) } }, fullTests.slice(1), /错题本已复听\s*1\/3\s*题[\s\S]*再复听 2 题，或练完 1 套、测 1 次就接上/],
  ['zero', { ...full, days: { ...full.days, '2026-12-04': undefined, '2026-12-03': undefined } }, fullTests.slice(1), /今天练完 1 套练听力或完成今日训练（3 轮）、[\s\S]*就开始/],
  ['zero-progress', { ...full, days: { ...full.days, '2026-12-04': d({ review: ['q1', 'q2'] }), '2026-12-03': undefined } }, fullTests.slice(1), /今天错题本已复听\s*2\/3\s*题[\s\S]*再复听 1 题/],
  ['empty', { v: 1, since: '2026-12-04', days: {} }, [], /还没有记录。[\s\S]*就开始/],
];
for (const [name, recs, tests, re] of states) {
  await seed('/report', recs, tests, name === 'empty' ? 0 : 7);
  assert.equal(await entryState(), name === 'zero-progress' ? 'zero-progress' : name);
  assert.match(await entry().innerText(), re, name);
  const h = (await entry().boundingBox())!.height;
  assert.ok(h >= 64, `${name}: entry touch height ${h}`);
  await entry().screenshot({ path: path.join(OUT, `02-entry-${name}.png`) });
}
log.push('PASS entry card: done / todo / progress 1/3 / zero (broken) / zero-progress / empty');

// 03 records, full data
await seed('/records', full, fullTests, 0);
{
  const t = await body();
  assert.match(t, /连续打卡\s*5\s*天|^[\s\S]*5\s*天/);
  assert.match(await page.locator('[data-testid="lr-week"]').innerText(), /最长连续\s*9\s*天/);
  assert.match(await page.locator('[data-testid="lr-week"]').innerText(), /累计打卡\s*15\s*天/);
  assert.equal(await page.locator('.lr-day').count(), 7);
  assert.equal(await page.locator('.lr-day.on').count(), 6, '6 of last 7 days checked (11/29 missing)');
  assert.match(await page.locator('[data-testid="lr-list"]').innerText(), /这天没练/);
  assert.ok(await page.getByRole('button', { name: '显示更早的记录' }).count(), 'older rows hidden behind the button');
  assert.doesNotMatch(t, /NaN/);
  assert.match(t, /完成今日训练（3 轮）/);
  assert.match(t, /近 7 天共\s*13\s*套/);
  assert.doesNotMatch(t, /还没开始记/);
  await noOverflow('records full');
  const dots = await page.locator('.lr-dot').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  assert.ok(dots.every((x) => x && /(已打卡|未打卡|没有记录)$/.test(x)), `dots have text labels ${dots}`);
}
await shot('03-records-full');

// older rows reveal
const before = await page.locator('.lr-row').count();
await page.getByRole('button', { name: '显示更早的记录' }).click();
assert.ok((await page.locator('.lr-row').count()) > before);

// 04 practice trend tab (+ tab touch target ≥44, keyboard)
await seed('/records', full, fullTests, 0);
const tabs = page.getByRole('tab');
for (const h of await tabs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) assert.ok(h >= 44, `tab height ${h}`);
await tabs.nth(1).click();
assert.equal(await page.locator('[data-testid="lr-trend"]').getAttribute('data-tab'), 'practice');
assert.match(await page.locator('[data-testid="lr-trend"]').innerText(), /每个点是当天练听力的答对率，没练的日子不画点/);
await page.keyboard.press('ArrowLeft');
assert.equal(await page.locator('[data-testid="lr-trend"]').getAttribute('data-tab'), 'test');
await tabs.nth(1).click();
const pts = await page.locator('[data-testid="lr-line"]').getAttribute('aria-label');
assert.ok(pts && !/NaN/.test(pts), pts ?? '');
await shot('04-trend-practice');
log.push('PASS trend tabs: click + arrow keys, ≥44px, practice line is overall (single line)');

// 05 first open (old user)
await seed('/records', { v: 1, since: '2026-12-04', days: { '2026-12-04': d({ sets: 1, answered: 5, correct: 4 }) } }, [sc(64, '2026-11-28')], 0);
{
  const t = await body();
  assert.match(t, /学习记录从这次更新开始/);
  assert.equal(await page.locator('.lr-day.is-none').count(), 6);
  assert.match(t, /这几天没有记录，不是你没练，是还没开始记/);
  assert.match(t, /完成今日训练（3 轮）/);
  assert.match(t, /目前只有 1 次测听力成绩/);
  assert.match(t, /练习没有记录/);
  assert.match(t, /测听力 64 分/);
  assert.match(t, /答对 4\/5 题/);
  assert.doesNotMatch(t, /NaN/);
  await noOverflow('records first-open');
}
await shot('05-first-open');

// 06 empty
await seed('/records', { v: 1, since: '2026-12-04', days: {} }, [], 0);
assert.ok(await page.locator('[data-testid="records-empty"]').count());
assert.equal(await page.locator('svg[data-testid="lr-line"]').count(), 0, 'no empty chart');
await noOverflow('records empty');
await shot('06-empty');
await page.getByRole('link', { name: '去练听力' }).click();
assert.match(page.url(), /#\/practice/);
log.push('PASS empty state: no charts, buttons route to /practice');

// reduced motion: bars do not animate
{
  const rctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', timezoneId: 'Asia/Shanghai' });
  const rp = await rctx.newPage();
  await rp.goto(`${APP}/#/`);
  await rp.evaluate((r) => { localStorage.setItem('memory-train-records', JSON.stringify(r)); }, { v: 1, since: '2026-12-01', days: { [new Date().toLocaleDateString('sv')]: d({ sets: 2, answered: 10, correct: 8 }) } });
  await rp.goto(`${APP}/#/records`);
  await rp.reload();
  await rp.waitForSelector('.lr-col .bar');
  assert.equal(await rp.locator('.lr-col .bar').first().evaluate((e) => getComputedStyle(e).animationName), 'none');
  const nctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference', timezoneId: 'Asia/Shanghai' });
  const np = await nctx.newPage();
  await np.goto(`${APP}/#/`);
  await np.evaluate((r) => { localStorage.setItem('memory-train-records', JSON.stringify(r)); }, { v: 1, since: '2026-12-01', days: { [new Date().toLocaleDateString('sv')]: d({ sets: 2, answered: 10, correct: 8 }) } });
  await np.goto(`${APP}/#/records`);
  await np.reload();
  await np.waitForSelector('.lr-col .bar');
  assert.equal(await np.locator('.lr-col .bar').first().evaluate((e) => getComputedStyle(e).animationName), 'lr-grow');
  await rctx.close(); await nctx.close();
  log.push('PASS prefers-reduced-motion: bars animate only with no-preference');
}

assert.deepEqual(errors, [], 'no page errors');
console.log(log.join('\n'));
await browser.close();
server.close();
