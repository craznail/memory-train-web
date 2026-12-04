// 生成 design/issue-18/*.html（真组件 SSR + 学习记录 mock，示例数据，非真实个人数据）。运行：
// npx tsx --import ../../scripts/test-asset-hooks.mjs build.mts
import React, { createElement as h } from 'react';
import { renderToStaticMarkup as R } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { writeFileSync } from 'node:fs';
(globalThis as any).React = React;

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 } });

const stat = (category: string, correct: number) => ({ category, correct, total: 1 });
const mk = (overall: number, date: string) => ({ overall, auditory: 78, antiInterference: 60, weakPoints: ['人物', '时间'], date, paperId: 'paper-a',
  categoryStats: [stat('时间', 0), stat('人物', 0), stat('地点', 1), stat('任务', 1), stat('数字', 1)], interferencePassed: true });
const latest = mk(72, '2026-12-04T09:00:00');
store.set('memory-train-score-history', JSON.stringify({ latest, history: [latest, mk(68, '2026-12-01T09:00:00'), mk(64, '2026-11-28T09:00:00')] }));

const { ScoreReport } = await import('../../src/pages/ScoreReport');
const { Chevron } = await import('../../src/components/v2/V2');
const hero1x = (await import('../../src/assets/illustrations/hero-elephant-landscape@1x.webp')).default;
const hero2x = (await import('../../src/assets/illustrations/hero-elephant-landscape@2x.webp')).default;
const empty1x = (await import('../../src/assets/illustrations/elephant-empty@1x.webp')).default;
const empty2x = (await import('../../src/assets/illustrations/elephant-empty@2x.webp')).default;

const fix = (html: string) => html.replace(/([A-Za-z0-9@_-]+)\.(webp|svg)/g, (m, n, ext) =>
  n === 'icon-entry-records' ? m : `../../src/assets/${ext === 'svg' ? 'icons' : 'illustrations'}/${m}`).replace(/href="\/[^"]*"/g, 'href="#"');
const page = (title: string, body: string) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<link rel="stylesheet" href="../../src/styles/global.css"><link rel="stylesheet" href="records.css"></head><body>${body}
<script>document.title='H='+Math.ceil(document.querySelector('.app-shell').getBoundingClientRect().bottom);</script></body></html>`;

const chevDark = '<svg class="chev" width="9" height="15" viewBox="0 0 7 12" aria-hidden="true"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const back = (t: string) => `<header class="app-header"><a href="#" class="wb-back"><svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true"><path d="M6 1L1 6l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>${t}</a></header>`;
const title = (t: string) => `<h1 class="page-title" style="padding:0 calc(var(--text-x) - var(--page-x));margin-top:-8px">${t}</h1>`;
const check = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const info = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.4" fill="currentColor"/></svg>';

// ---------- mock：今天 2026-12-04（周五） ----------
type Day = { d: string; wk: string; sets: number | null; ok: number; all: number; test?: number };
const days: Day[] = [   // 旧 → 新，近 7 天
  { d: '11/28', wk: '六', sets: 2, ok: 8, all: 10, test: 64 },
  { d: '11/29', wk: '日', sets: 0, ok: 0, all: 0 },
  { d: '11/30', wk: '一', sets: 3, ok: 12, all: 15 },
  { d: '12/01', wk: '二', sets: 2, ok: 7, all: 10, test: 68 },
  { d: '12/02', wk: '三', sets: 1, ok: 4, all: 5 },
  { d: '12/03', wk: '四', sets: 3, ok: 13, all: 15 },
  { d: '12/04', wk: '五', sets: 2, ok: 9, all: 10, test: 72 },
];
const pct = (a: number, b: number) => Math.round((a / b) * 100);

// ---------- 组件 ----------
const banner = (streak: number, status: 'done' | 'todo' | 'zero' | 'progress', sets: number) => `<section class="card report-banner lr-banner" aria-label="连续打卡"><img src="${hero1x}" srcset="${hero1x} 1x, ${hero2x} 2x" alt="" aria-hidden="true"><div class="inner"><h2>连续打卡</h2>
<div class="total"><strong>${streak}</strong><span>天</span></div>
${status === 'done' ? `<div class="lr-today">${check}今天已打卡 · 已练 ${sets} 套</div>` : status === 'todo' ? `<div class="lr-today is-todo">今天还没打卡，任一项都能接上</div>` : status === 'progress' ? `<div class="lr-today is-todo">错题本已复听 1/3 题</div>` : `<div class="lr-today is-zero">今天还没打卡，任一项都能开始</div>`}</div></section>`;

const RULE = '当天完成任一项就算打卡：<br>练完 1 套练听力、完成今日训练、<br>测 1 次听力，或错题本复听满 3 题。<br>中途退出的一套不算，错题本按已作答题数累计。';
const week = (ds: (Day | null)[], meta: string) => `<section class="card" aria-labelledby="wk-h"><div class="v2-section-h"><h2 id="wk-h">近 7 天打卡</h2><span>任一项就算</span></div>
<ul class="lr-week" style="list-style:none">${ds.map((x, i) => {
  const today = i === 6; const on = !!x && ((x.sets ?? 0) > 0 || !!x.test); const none = !x;
  const wk = ['六', '日', '一', '二', '三', '四', '五'][i];
  return `<li class="lr-day${on ? ' on' : ''}${today ? ' is-today' : ''}${none ? ' is-none' : ''}"><span class="lr-dot" role="img" aria-label="${today ? '今天' : '周' + wk}${on ? '已打卡' : none ? '没有记录' : '未打卡'}">${on ? check : ''}</span><span>${today ? '今天' : '周' + wk}</span></li>`; }).join('')}</ul>
<p class="lr-rule">${RULE}</p><div class="lr-meta">${meta}</div></section>`;

const bars = (ds: (Day | null)[], sub: string, cap: string) => {
  const max = Math.max(3, ...ds.map((x) => x?.sets ?? 0));
  return `<section class="card" aria-labelledby="vol-h"><div class="v2-section-h"><h2 id="vol-h">每日练习量</h2><span>${cap}</span></div>
<div class="lr-bars" role="img" aria-label="每日练习量：${ds.map((x, i) => `${x ? x.d : '无记录'} ${x ? x.sets + ' 套' : ''}`).join('，')}">${ds.map((x, i) => {
  const t = i === 6;
  return `<div class="lr-col${t ? ' is-today' : ''}">${x ? `<span class="n${x.sets ? '' : ' is-zero'}">${x.sets}</span><span class="bar${x.sets ? '' : ' is-zero'}" style="height:${x.sets ? Math.round((x.sets / max) * 100) : 4}px"></span>` : `<span class="n is-zero">—</span><span class="bar is-none"></span>`}</div>`; }).join('')}</div>
<div class="lr-xl">${ds.map((x, i) => `<span class="${i === 6 ? 'is-today' : ''}">${i === 6 ? '今天' : x ? x.d : ''}</span>`).join('')}</div>
<p class="lr-sub">${sub}</p></section>`;
};

// 折线（风格同 HistoryLine）
const line = (pts: { x: string; v: number }[], label: string, note = '') => {
  const W = 330, H = 170, L = 30, Rr = 14, T = 22, B = 30;
  const x = (i: number) => (pts.length === 1 ? (L + W - Rr) / 2 : L + (i * (W - L - Rr)) / (pts.length - 1));
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const ln = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const area = `${x(0)},${y(0)} ${ln} ${x(pts.length - 1)},${y(0)}`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label}：${pts.map((p) => `${p.x} ${p.v}`).join('，')}"><defs><linearGradient id="hf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6A865" stop-opacity=".35"/><stop offset="1" stop-color="#F6A865" stop-opacity="0"/></linearGradient></defs>
${[0, 25, 50, 75, 100].map((v) => `<g><line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#F3DCC4" ${v ? 'stroke-dasharray="3 4"' : ''}/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#6B5449">${v}</text></g>`).join('')}
${pts.length > 1 ? `<polygon points="${area}" fill="url(#hf)"/><polyline points="${ln}" fill="none" stroke="#CF5A0B" stroke-width="2.5" stroke-linejoin="round"/>` : ''}
${pts.map((p, i) => `<g><circle cx="${x(i)}" cy="${y(p.v)}" r="4.5" fill="#CF5A0B" stroke="#fff" stroke-width="1.5"/><text x="${x(i) + (i === 0 && pts.length > 1 ? 10 : 0)}" y="${y(p.v) - 9}" text-anchor="middle" font-size="11" font-weight="700" fill="#B04A12">${p.v}</text><text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#6B5449">${p.x}</text></g>`).join('')}</svg>${note}`;
};
const trend = (tab: 'test' | 'practice', pts: { x: string; v: number }[], cap: string, note = '') => `<section class="card" aria-labelledby="tr-h"><div class="v2-section-h"><h2 id="tr-h">正确率走势</h2><span>${cap}</span></div>
<div class="lr-seg" role="tablist" aria-label="走势类型"><button role="tab" aria-selected="${tab === 'test'}">测听力 · 分</button><button role="tab" aria-selected="${tab === 'practice'}">练听力 · 正确率</button></div>
${line(pts, tab === 'test' ? '测听力成绩' : '练听力每日正确率', note)}</section>`;

const rowFor = (x: Day, today: boolean, noPractice = false) => x.sets === 0 && !x.test ? `<li class="lr-row"><div class="lr-date"><b>${x.d}</b><span>周${x.wk}</span></div><div class="lr-body"><strong>这天没练</strong><small>连续打卡在这天中断</small></div><div class="lr-pct is-none"><b>—</b></div></li>` : `<li class="lr-row"><div class="lr-date${today ? ' is-today' : ''}"><b>${x.d}</b><span>${today ? '今天' : '周' + x.wk}</span></div><div class="lr-body">
${noPractice ? `<strong>练习没有记录</strong><small>记录从 12/04 开始</small>` : `<strong>练听力 ${x.sets} 套</strong><small>答对 ${x.ok}/${x.all} 题</small>`}${x.test ? `<span class="lr-tag">测听力 ${x.test} 分</span>` : ''}</div>
<div class="lr-pct${noPractice ? ' is-none' : ''}">${noPractice ? '<b>—</b>' : `<b>${pct(x.ok, x.all)}%</b><span>正确率</span>`}</div></li>`;
const list = (rows: string, more = '') => `<section class="card" aria-labelledby="ls-h"><div class="v2-section-h"><h2 id="ls-h">按天记录</h2><span>最新在上</span></div><ul class="lr-list" style="list-style:none">${rows}</ul>${more}</section>`;

const entry = (t: string, s: string, empty = false) => `<a href="#" class="card wb-entry press${empty ? ' is-empty' : ''}" aria-label="学习记录，${s.replace(/<[^>]+>/g, '')}"><img src="icon-entry-records.svg" alt="" aria-hidden="true" width="44" height="44"><span class="wb-entry-body"><span class="serif wb-entry-t">${t}</span><span class="wb-entry-s">${s}</span></span><span class="wb-entry-chev">${chevDark}</span></a>`;
const entry2 = (t: string, s: string, empty = false) => entry(t, s, empty).replace('class="card wb-entry', 'class="card wb-entry is-multi');
const E_STREAK = entry('学习记录', '连续打卡 <b>5</b> 天 · 今天已打卡');
const E_TODO = entry2('学习记录', '已连续 <b>5</b> 天 · 今天还没打卡<br>练完 1 套练听力或今日训练、<br>测 1 次听力，或错题本复听满 3 题就接上');
const E_PROG = entry2('学习记录', '已连续 <b>5</b> 天 · 错题本已复听 <b>1/3</b> 题<br>再复听 2 题，或练完 1 套、测 1 次就接上');
const E_ZERO = entry2('学习记录', '今天练完 1 套练听力或今日训练、<br>测 1 次听力，或错题本复听满 3 题就开始');
const E_EMPTY = entry2('学习记录', '还没有记录。<br>练完 1 套练听力或今日训练、<br>测 1 次听力，或错题本复听满 3 题就开始', true);

const shell = (inner: string, backTo = '能力报告') => `<div class="app-shell">${back(backTo)}${title('学习记录')}<main class="stack">${inner}<a href="#" class="btn-secondary" style="margin-top:6px">返回能力报告</a></main></div>`;
const trendPts = days.filter((x) => x.test).map((x) => ({ x: x.d, v: x.test! }));
const prPts = days.filter((x) => x.all).map((x) => ({ x: x.d, v: pct(x.ok, x.all) }));

// 01 能力报告入口
let rep = R(h(MemoryRouter, null, h(ScoreReport)));
rep = rep.replace('class="card wb-entry press is-empty', 'class="card wb-entry press').replace('还没有错题，继续保持', '<b>7</b> 题待复习');
const ix = rep.indexOf('<a class="btn-gradient btn-cta press"');
rep = rep.slice(0, ix) + E_STREAK.replace('class="card', 'class="card enter ') + rep.slice(ix);
writeFileSync('01-entry-report.html', page('能力报告入口', fix(rep)));

// 02 入口状态
const lab = (t: string) => `<p class="muted" style="padding:0 6px;margin-top:10px">${t}</p>`;
writeFileSync('02-entry-states.html', page('入口状态', fix(`<div class="app-shell"><div class="stack">${lab('今天已打卡')}${E_STREAK}${lab('今天还没打卡（昨天连续 5 天，今天结束前都还算数）')}${E_TODO}${lab('今天还没打卡，错题本已复听 1/3 题')}${E_PROG}${lab('断了（连续 0 天）')}${E_ZERO}${lab('一条记录都没有（入口仍显示，文案变轻）')}${E_EMPTY}</div></div>`)));

// 03 有数据（7 天，测听力）
writeFileSync('03-records-full.html', page('学习记录', fix(shell([
  banner(5, 'done', 2),
  week(days, '<span>最长连续 <b>9</b> 天</span><span>累计打卡 <b>23</b> 天</span>'),
  bars(days, '近 7 天共 <b>13</b> 套 · 日均 1.9 套。', '近 7 天'),
  trend('test', trendPts, '最近 3 次测听力'),
  list([...days].reverse().map((x, i) => rowFor(x, i === 0)).join(''), '<a href="#" class="btn-secondary lr-more">显示更早的记录</a>'),
].join('')))));

// 04 练听力走势
writeFileSync('04-trend-practice.html', page('练听力走势', fix(shell([
  trend('practice', prPts, '最近 6 个练习日', `<p class="lr-chart-empty">每个点是当天练听力的答对率，没练的日子不画点。</p>`),
  list([...days].reverse().slice(0, 3).map((x, i) => rowFor(x, i === 0)).join('')),
].join('')))));

// 05 第一次打开（老用户）：1 次测听力历史 + 练习从今天起
const one: (Day | null)[] = [null, null, null, null, null, null, { d: '12/04', wk: '五', sets: 1, ok: 4, all: 5 }];
writeFileSync('05-first-open.html', page('第一次打开', fix(shell([
  banner(1, 'done', 1),
  `<div class="lr-note">${info}<span><b>学习记录从这次更新开始。</b><br>之前练过的天数和套数没法补记，这里不会有。</span></div>`,
  week(one, '<span>最长连续 <b>1</b> 天</span><span>累计打卡 <b>1</b> 天</span>'),
  bars(one, '这几天没有记录，不是你没练，是还没开始记。', '今天起'),
  trend('test', [{ x: '11/28', v: 64 }], '1 次测听力', `<p class="lr-chart-empty">目前只有 1 次测听力成绩。<br>再测 1 次，这里就会画出成绩变化。</p>`),
  list(rowFor(one[6]!, true) + rowFor({ d: '11/28', wk: '六', sets: 0, ok: 0, all: 0, test: 64 }, false, true)),
].join('')))));

// 06 空态
writeFileSync('06-empty.html', page('空态', fix(shell(`<div class="card lr-empty enter"><img src="${empty1x}" srcset="${empty1x} 1x, ${empty2x} 2x" width="180" height="150" alt="" aria-hidden="true">
<div class="serif lr-empty-t">还没有学习记录</div><p class="muted lr-empty-s">练完 1 套练听力或今日训练、<br>测 1 次听力，或错题本复听满 3 题，<br>就会开始记录天数和正确率。</p>
<a href="#" class="btn-gradient press">去练听力</a><a href="#" class="btn-secondary">去测听力</a></div>
<div class="lr-note">${info}<span>记录只保存在这台设备上，换手机或清除数据后会重新开始。</span></div>`))));
console.log('ok');
