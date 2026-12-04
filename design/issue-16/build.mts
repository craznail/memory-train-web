// 生成 design/issue-16/*.html（真组件 SSR + 错题本 mock）。运行：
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

const d = new Date();
const key = `memory-train-daily-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = key.replace('memory-train-daily-', '');
store.set(key, JSON.stringify({ date, currentIndex: 1, completed: false, rounds: [true, true, false].map((x, i) => ({ paperId: `p${i}`, withInterference: i === 0, done: x })) }));
const stat = (category: string, correct: number) => ({ category, correct, total: 1 });
const latest = { overall: 72, auditory: 78, antiInterference: 60, weakPoints: ['人物', '时间'], date: '2026-12-04T09:00:00', paperId: 'paper-a',
  categoryStats: [stat('时间', 0), stat('人物', 0), stat('地点', 1), stat('任务', 1), stat('数字', 1)].map((s, i) => ({ ...s, correct: [0, 0, 1, 1, 1][i] })), interferencePassed: true };
store.set('memory-train-score-history', JSON.stringify({ latest, history: [latest, { ...latest, overall: 68, date: '2026-12-01T09:00:00' }, { ...latest, overall: 64, date: '2026-11-28T09:00:00' }] }));

const { Home } = await import('../../src/pages/Home');
const { ScoreReport } = await import('../../src/pages/ScoreReport');
const { PlayCard, ChoiceList, Chevron, ProgressBar } = await import('../../src/components/v2/V2');
const { CategoryIcon } = await import('../../src/components/v2/ReportParts');
const hero1x = (await import('../../src/assets/illustrations/hero-elephant-landscape@1x.webp')).default;
const hero2x = (await import('../../src/assets/illustrations/hero-elephant-landscape@2x.webp')).default;

const fix = (html: string) => html.replace(/([A-Za-z0-9@_-]+)\.(webp|svg)/g, (m, n, ext) =>
  n === 'icon-entry-wrongbook' ? m : `../../src/assets/${ext === 'svg' ? 'icons' : 'illustrations'}/${m}`).replace(/href="\/[^"]*"/g, 'href="#"');

const page = (title: string, body: string) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<link rel="stylesheet" href="../../src/styles/global.css"><link rel="stylesheet" href="wrongbook.css"></head><body>${body}
<script>document.title='H='+Math.ceil(document.querySelector('.app-shell').getBoundingClientRect().bottom);</script></body></html>`;

const chev = R(h(Chevron));
const chevDark = '<svg class="chev" width="9" height="15" viewBox="0 0 7 12" aria-hidden="true"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const back = (t: string) => `<header class="app-header"><a href="#" class="wb-back"><svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true"><path d="M6 1L1 6l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>${t}</a></header>`;
const title = (t: string) => `<h1 class="page-title" style="padding:0 calc(var(--text-x) - var(--page-x));margin-top:-8px">${t}</h1>`;
const icon = (c: string, s = 34) => R(h(CategoryIcon as any, { category: c, size: s }));

// ---- 入口卡 ----
const entry = (n: number) => `<a href="#" class="card wb-entry press${n ? '' : ' is-empty'}" aria-label="${n ? `错题本，${n > 99 ? '99+' : n} 题待复习` : '错题本，还没有错题'}">
<img src="icon-entry-wrongbook.svg" alt="" aria-hidden="true" width="44" height="44"><span class="wb-entry-body"><span class="serif wb-entry-t">错题本</span>
<span class="wb-entry-s">${n ? `<b>${n > 99 ? '99+' : n}</b> 题待复习` : '还没有错题，继续保持'}</span></span><span class="wb-entry-chev">${chevDark}</span></a>`;

let home = R(h(MemoryRouter, null, h(Home))).replace('score-badge-num">—<', 'score-badge-num">72<');
home = home.replace('<section class="home-sec enter">', entry(7).replace('class="card', 'class="card enter ') + '<section class="home-sec enter">');
writeFileSync('07-entry-home.html', page('首页入口', fix(home)));

let rep = R(h(MemoryRouter, null, h(ScoreReport)));
const ix = rep.indexOf('<a class="btn-gradient btn-cta press"');
rep = rep.slice(0, ix) + entry(7) + rep.slice(ix);
writeFileSync('08-entry-report.html', page('能力报告入口', fix(rep)));

writeFileSync('09-entry-states.html', page('入口状态', fix(`<div class="app-shell"><div class="stack">
<p class="muted" style="padding:0 6px">有错题（7）</p>${entry(7)}<p class="muted" style="padding:0 6px;margin-top:8px">超过 99 题显示「99+」</p>${entry(123)}<p class="muted" style="padding:0 6px;margin-top:8px">没有错题（仍显示入口，文案变轻）</p>${entry(0)}</div></div>`)));

// ---- 1 列表页 ----
type It = { src: string; stem: string; n: number; from: string };
const groups: { c: string; items: It[] }[] = [
  { c: '时间', items: [{ src: '第 3 套 · 家庭聚会', stem: '小陈几点去超市？', n: 0, from: '练听力' }, { src: '第 2 套 · 出差行程', stem: '张敏要赶几点的航班？', n: 1, from: '测听力' }] },
  { c: '人物', items: [{ src: '第 1 套 · 周末安排', stem: '小李约了谁一起讨论项目方案？', n: 0, from: '测听力' }] },
  { c: '地点', items: [{ src: '第 2 套 · 买文具', stem: '他们是在哪里买的文具？', n: 0, from: '练听力' }, { src: '第 1 套 · 借书', stem: '小明先去哪个楼层找书？', n: 1, from: '练听力' }] },
  { c: '任务', items: [{ src: '第 4 套 · 春游通知', stem: '到了公园以后，大家首先要做什么？', n: 0, from: '练听力' }] },
  { c: '数字', items: [{ src: '第 5 套 · 生日礼物', stem: '一共准备了几份生日礼物？', n: 0, from: '练听力' }] },
];
const prog = (n: number) => `<span class="wb-prog" aria-label="答对 ${n}/2"><span aria-hidden="true"><i class="${n >= 1 ? 'on' : ''}"></i><i class="${n >= 2 ? 'on' : ''}"></i></span><em>答对 ${n}/2</em></span>`;
const card = (it: It) => `<a href="#" class="card wb-item press"><span class="wb-item-body"><span class="wb-meta">${it.src} · ${it.from}</span><span class="wb-stem">${it.stem}</span>${prog(it.n)}</span><span class="wb-chev">${chevDark}</span></a>`;
const total = groups.reduce((a, g) => a + g.items.length, 0);
const listBody = `<div class="app-shell">${back('首页')}${title('错题本')}<main class="stack">
<section class="card report-banner" aria-label="待复习"><img src="${hero1x}" srcset="${hero1x} 1x, ${hero2x} 2x" alt="" aria-hidden="true"><div class="inner"><h2>待复习</h2><div class="muted">每题答对 2 次，就移出错题本</div><div class="total"><strong>${total}</strong><span>题</span></div></div></section>
<nav class="wb-chips" aria-label="按类别跳转">${['时间', '人物', '地点', '任务', '数字'].map((c) => `<a href="#g-${c}" class="wb-chip"><span>${c}</span><b>${groups.find((g) => g.c === c)!.items.length}</b></a>`).join('')}</nav>
${groups.map((g) => `<section class="wb-group" id="g-${g.c}" aria-labelledby="h-${g.c}"><div class="wb-group-hd">${icon(g.c)}<h2 id="h-${g.c}">${g.c}</h2><span class="wb-count">${g.items.length} 题</span><a href="#" class="wb-review">复习本类${chevDark}</a></div>${g.items.map(card).join('')}</section>`).join('')}
<a href="#" class="btn-secondary" style="margin-top:6px">返回首页</a></main></div>`;
writeFileSync('01-list.html', page('错题本', fix(listBody)));

// ---- 2 回放页 ----
const q = { id: 'x', prompt: '小陈几点去超市？', answer: '下午两点', choices: ['上午十点', '中午十二点', '下午两点', '晚上六点'], category: '时间' } as any;
const playCard = R(h(PlayCard as any, { phase: 'answering', playedOnce: true, onPlay() {}, onReplay() {}, img1x: hero1x, img2x: hero2x }));
const progress = R(h(ProgressBar as any, { index: 0, total: 2 }));
const info = (n: number) => `<section class="card wb-info" aria-label="题目来源">${icon('时间', 38)}<span class="wb-info-body"><strong>时间 · 复习本类</strong><span class="wb-meta">第 3 套 · 家庭聚会 · 练听力</span></span>${prog(n).replace('wb-prog"', 'wb-prog"').replace(/<span class="wb-prog"[^>]*>(<span aria-hidden="true">.*?<\/span>)<em>(.*?)<\/em><\/span>/, '<span class="wb-prog" aria-label="答对 ' + n + '/2">$1<em>$2</em></span>')}</section>`;
const choicesHtml = (sel: string, mode: 'none' | 'ok' | 'bad') => {
  if (mode === 'none') return R(h(ChoiceList as any, { question: q, value: sel, onChange() {} }));
  return `<div class="stack" style="gap:10px">${q.choices.map((c: string, i: number) => {
    const isAns = c === q.answer, isSel = c === sel;
    const cls = isAns ? ' is-correct' : isSel ? ' is-wrong' : '';
    const tag = isAns ? `<span class="tag">✓ 正确答案</span>` : isSel ? `<span class="tag">✗ 你的选择</span>` : '';
    return `<div class="opt-v2 is-locked${cls}" role="radio" aria-checked="${isSel}" aria-disabled="true"><span class="letter" aria-hidden="true">${String.fromCharCode(65 + i)}</span><span>${c}</span>${tag}</div>`;
  }).join('')}</div>`;
};
const correct = `<img src="elephant-correct@1x.webp" srcset="elephant-correct@1x.webp 1x, elephant-correct@2x.webp 2x" width="64" height="64" alt="" aria-hidden="true">`;
const wrong = correct.replace(/correct/g, 'wrong');
const fb = (ok: boolean, t: string, s: string) => `<div class="feedback ${ok ? 'feedback--ok' : 'feedback--bad'}" role="status">${ok ? correct : wrong}<span class="feedback-text">${t}<span class="feedback-sub">${s}</span></span></div>`;
const replay = (o: { sel: string; mode: 'none' | 'ok' | 'bad'; n: number; below: string; name: string; t: string }) => {
  const body = `<div class="app-shell">${back('错题本')}${title('错题回放')}<main class="stack">${info(o.n)}${progress}${playCard}<div class="v2-q-title">${q.prompt}</div>${choicesHtml(o.sel, o.mode)}${o.below}</main></div>`;
  writeFileSync(o.name + '.html', page(o.t, fix(body)));
};
const cta = (t: string, dis = false) => `<button type="button" class="btn-gradient btn-cta press" ${dis ? 'disabled' : ''}>${t}${dis ? '' : chev}</button>`;
replay({ name: '02-replay-answering', t: '回放-作答', sel: '下午两点', mode: 'none', n: 0, below: cta('提交答案') });
replay({ name: '03-feedback-correct-1', t: '回放-答对第1次', sel: '下午两点', mode: 'ok', n: 1, below: fb(true, '答对了！', '已答对 1 次，明天再来一次') + cta('下一题') });
replay({ name: '04-feedback-removed', t: '回放-答对第2次移出', sel: '下午两点', mode: 'ok', n: 2,
  below: fb(true, '连续答对 2 次！', '这道题掌握了') + `<div class="wb-toast" role="status"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#8FE3A2"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#2B1A12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>已移出错题本，还剩 6 题</div>` + cta('下一题') });
replay({ name: '05-feedback-wrong', t: '回放-答错', sel: '中午十二点', mode: 'bad', n: 0,
  below: fb(false, '答错了，正确答案是「下午两点」', '需连续答对 2 次，明天从 0/2 再来') + cta('下一题') });

// ---- 空状态 ----
const empty = `<div class="app-shell">${back('首页')}${title('错题本')}<main class="stack"><div class="card report-empty enter"><img src="elephant-empty@1x.webp" srcset="elephant-empty@1x.webp 1x, elephant-empty@2x.webp 2x" width="180" height="150" alt="" aria-hidden="true">
<div class="serif report-empty-t">还没有错题，继续保持</div><p class="muted report-empty-s">练听力和测听力里答错的题，会自动收进这里。每题答对 2 次就移出。</p><a href="#" class="btn-gradient press">去练听力</a></div><a href="#" class="btn-secondary">返回首页</a></main></div>`;
writeFileSync('06-empty.html', page('错题本空状态', fix(empty.replace('</main>', '</main>')) + `<style>
.report-empty { display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; padding:24px 20px 28px; border-radius:var(--radius-lg); }
.report-empty img { object-fit: contain; } .report-empty-t { font-size:19px; line-height:1.35; margin-top:4px; } .report-empty-s { max-width:260px; line-height:1.6; } .report-empty .btn-gradient { margin-top:8px; padding:0 40px; }</style>`));
