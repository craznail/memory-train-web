import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { loadScoreHistory } from '../lib/storage';
import { localDayKey } from '../lib/wrongBook';
import {
  REVIEW_CHECKIN_MIN,
  buildDayRows,
  computeStreak,
  entryState,
  isEmptyRecords,
  loadRecords,
  pct,
  practiceTrend,
  recentDays,
  shortDay,
  testTrend,
  weekdayLabel,
  type DayRow,
  type DayView,
  type EntryState,
  type TrendPoint,
} from '../lib/records';
import hero1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import hero2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import empty1x from '../assets/illustrations/elephant-empty@1x.webp';
import empty2x from '../assets/illustrations/elephant-empty@2x.webp';

const ROWS_STEP = 7;

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Info = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 11v6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="12" cy="7.6" r="1.4" fill="currentColor" /></svg>
);
const Back = () => (
  <Link to="/report" className="wb-back">
    <svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true"><path d="M6 1L1 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    能力报告
  </Link>
);

const dayName = (d: DayView) => (d.isToday ? '今天' : `周${weekdayLabel(d.day)}`);

function Banner({ entry, todaySets }: { entry: EntryState; todaySets: number }) {
  const { kind, streak, review } = entry;
  const pill =
    kind === 'done' ? (
      <div className="lr-today"><Check />今天已打卡{todaySets > 0 ? ` · 已练 ${todaySets} 套` : ''}</div>
    ) : kind === 'progress' || kind === 'zero-progress' ? (
      <div className="lr-today is-todo">错题本已复听 {review}/{REVIEW_CHECKIN_MIN} 题</div>
    ) : kind === 'todo' ? (
      <div className="lr-today is-todo">今天还没打卡，任一项都能接上</div>
    ) : (
      <div className="lr-today is-zero">今天还没打卡，任一项都能开始</div>
    );
  return (
    <section className="card report-banner lr-banner" aria-label="连续打卡" data-testid="lr-banner" data-state={kind}>
      <img src={hero1x} srcSet={`${hero1x} 1x, ${hero2x} 2x`} alt="" aria-hidden="true" />
      <div className="inner">
        <h2>连续打卡</h2>
        <div className="total" data-testid="lr-streak"><strong>{streak}</strong><span>天</span></div>
        {pill}
      </div>
    </section>
  );
}

function Week({ days, longest, total }: { days: DayView[]; longest: number; total: number }) {
  return (
    <section className="card" aria-labelledby="wk-h" data-testid="lr-week">
      <div className="v2-section-h"><h2 id="wk-h">近 7 天打卡</h2><span>任一项就算</span></div>
      <ul className="lr-week" style={{ listStyle: 'none' }}>
        {days.map((d) => {
          const state = d.checkedIn ? '已打卡' : d.none ? '没有记录' : '未打卡';
          return (
            <li key={d.day} className={`lr-day${d.checkedIn ? ' on' : ''}${d.isToday ? ' is-today' : ''}${d.none ? ' is-none' : ''}`} data-day={d.day}>
              <span className="lr-dot" role="img" aria-label={`${dayName(d)}${state}`}>{d.checkedIn ? <Check /> : null}</span>
              <span>{dayName(d)}</span>
            </li>
          );
        })}
      </ul>
      <p className="lr-rule">
        当天完成任一项就算打卡：<br />练完 1 套练听力、完成今日训练、<br />测 1 次听力，或错题本复听满 {REVIEW_CHECKIN_MIN} 题。<br />中途退出的一套不算，错题本按已作答题数累计。
      </p>
      <div className="lr-meta">
        <span>最长连续 <b>{longest}</b> 天</span>
        <span>累计打卡 <b>{total}</b> 天</span>
      </div>
    </section>
  );
}

function Bars({ days, since, today }: { days: DayView[]; since: string; today: string }) {
  const max = Math.max(3, ...days.map((d) => d.sets));
  const hasNone = days.some((d) => d.none);
  const total = days.reduce((a, d) => a + d.sets, 0);
  const counted = days.filter((d) => !d.none).length;
  const cap = hasNone ? (since === today ? '今天起' : `${shortDay(since)} 起`) : '近 7 天';
  const label = days.map((d) => (d.none ? `${shortDay(d.day)} 没有记录` : `${shortDay(d.day)} ${d.sets} 套`)).join('，');
  return (
    <section className="card" aria-labelledby="vol-h" data-testid="lr-volume">
      <div className="v2-section-h"><h2 id="vol-h">每日练习量</h2><span>{cap}</span></div>
      <div className="lr-bars" role="img" aria-label={`每日练习量：${label}`}>
        {days.map((d) => (
          <div key={d.day} className={`lr-col${d.isToday ? ' is-today' : ''}`}>
            {d.none ? (
              <>
                <span className="n is-zero">—</span>
                <span className="bar is-none" />
              </>
            ) : (
              <>
                <span className={`n${d.sets ? '' : ' is-zero'}`}>{d.sets}</span>
                <span className={`bar${d.sets ? '' : ' is-zero'}`} style={{ height: d.sets ? Math.round((d.sets / max) * 100) : 4 }} />
              </>
            )}
          </div>
        ))}
      </div>
      <div className="lr-xl" aria-hidden="true">
        {days.map((d) => <span key={d.day} className={d.isToday ? 'is-today' : ''}>{d.isToday ? '今天' : d.none ? '' : shortDay(d.day)}</span>)}
      </div>
      <p className="lr-sub">
        {hasNone
          ? '这几天没有记录，不是你没练，是还没开始记。'
          : <>近 7 天共 <b>{total}</b> 套 · 日均 {(total / Math.max(1, counted)).toFixed(1)} 套。</>}
      </p>
    </section>
  );
}

function Line({ pts, label }: { pts: TrendPoint[]; label: string }) {
  const W = 330, H = 170, L = 30, R = 14, T = 22, B = 30;
  const x = (i: number) => (pts.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (pts.length - 1));
  const y = (v: number) => T + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - T - B);
  const line = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const area = `${x(0)},${y(0)} ${line} ${x(pts.length - 1)},${y(0)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${label}：${pts.map((p) => `${p.x} ${p.v}`).join('，')}`} data-testid="lr-line">
      <defs>
        <linearGradient id="lr-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F6A865" stopOpacity="0.35" /><stop offset="1" stopColor="#F6A865" stopOpacity="0" /></linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#F3DCC4" strokeDasharray={v ? '3 4' : undefined} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--color-text-secondary)">{v}</text>
        </g>
      ))}
      {pts.length > 1 && <polygon points={area} fill="url(#lr-fill)" />}
      {pts.length > 1 && <polyline points={line} fill="none" stroke="var(--color-primary-score)" strokeWidth="2.5" strokeLinejoin="round" />}
      {pts.map((p, i) => (
        <g key={`${p.x}-${i}`}>
          <circle cx={x(i)} cy={y(p.v)} r="4.5" fill="var(--color-primary-score)" stroke="#fff" strokeWidth="1.5" />
          <text x={x(i) + (i === 0 && pts.length > 1 ? 10 : 0)} y={y(p.v) - 9} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-primary-text)">{p.v}</text>
          <text x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--color-text-secondary)">{p.x}</text>
        </g>
      ))}
    </svg>
  );
}

type Tab = 'test' | 'practice';

function Trend({ test, practice }: { test: TrendPoint[]; practice: TrendPoint[] }) {
  const [tab, setTab] = useState<Tab>(test.length === 0 && practice.length > 0 ? 'practice' : 'test');
  const refs = useRef<Record<Tab, HTMLButtonElement | null>>({ test: null, practice: null });
  const pts = tab === 'test' ? test : practice;
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next: Tab = tab === 'test' ? 'practice' : 'test';
    setTab(next);
    refs.current[next]?.focus();
  };
  const caption = tab === 'test' ? (pts.length ? `最近 ${pts.length} 次测听力` : '') : pts.length ? `最近 ${pts.length} 个练习日` : '';
  const note =
    tab === 'test'
      ? pts.length === 0
        ? '还没有测听力成绩。测 1 次，这里就会画出成绩变化。'
        : pts.length === 1
          ? <>目前只有 1 次测听力成绩。<br />再测 1 次，这里就会画出成绩变化。</>
          : null
      : pts.length === 0
        ? '练完 1 套练听力后，这里会画出当天答对率。'
        : pts.length === 1
          ? <>目前只有 1 个练习日。<br />再练 1 天，这里就会画出走势。</>
          : '每个点是当天练听力的答对率，没练的日子不画点。';
  return (
    <section className="card" aria-labelledby="tr-h" data-testid="lr-trend" data-tab={tab}>
      <div className="v2-section-h"><h2 id="tr-h">正确率走势</h2><span>{caption}</span></div>
      <div className="lr-seg" role="tablist" aria-label="走势类型" onKeyDown={onKey}>
        {([['test', '测听力 · 分'], ['practice', '练听力 · 正确率']] as const).map(([id, text]) => (
          <button
            key={id}
            ref={(el) => { refs.current[id] = el; }}
            type="button"
            role="tab"
            id={`lr-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="lr-trend-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            {text}
          </button>
        ))}
      </div>
      <div id="lr-trend-panel" role="tabpanel" aria-labelledby={`lr-tab-${tab}`}>
        {pts.length > 0 && <Line pts={pts} label={tab === 'test' ? '测听力成绩' : '练听力每日正确率'} />}
        {note && <p className="lr-chart-empty">{note}</p>}
      </div>
    </section>
  );
}

function Row({ r, streakAlive, since }: { r: DayRow; streakAlive: boolean; since: string }) {
  const tags = (
    <>
      {r.scores.map((s, i) => <span key={`s${i}`} className="lr-tag">测听力 {s} 分</span>)}
      {r.review > 0 && r.checkedIn && <span className="lr-tag">错题本复听 {r.review} 题</span>}
    </>
  );
  const date = (
    <div className={`lr-date${r.isToday ? ' is-today' : ''}`}>
      <b>{shortDay(r.day)}</b>
      <span>{dayName(r)}</span>
    </div>
  );
  const dash = <div className="lr-pct is-none"><b aria-label="无">—</b></div>;
  let body: React.ReactNode;
  let right: React.ReactNode = dash;
  if (r.none) {
    body = (<><strong>练习没有记录</strong><small>记录从 {shortDay(since)} 开始</small>{tags}</>);
  } else if (r.sets > 0) {
    const p = pct(r.correct, r.answered);
    body = (<><strong>练听力 {r.sets} 套</strong><small>{r.answered > 0 ? `答对 ${r.correct}/${r.answered} 题` : '没有作答'}</small>{tags}</>);
    if (p !== null) right = <div className="lr-pct"><b>{p}%</b><span>正确率</span></div>;
  } else if (r.checkedIn) {
    body = (<><strong>没有练听力套数</strong><small>当天已靠其他项目打卡</small>{tags}</>);
  } else if (r.isToday) {
    body = (<><strong>今天还没练</strong><small>{r.review > 0 ? `错题本已复听 ${r.review}/${REVIEW_CHECKIN_MIN} 题` : streakAlive ? '今天结束前完成任一项，就接上连续' : '完成任一项就开始打卡'}</small>{tags}</>);
  } else {
    body = (<><strong>这天没练</strong><small>{r.prevChecked ? '连续打卡在这天中断' : '没有打卡'}{r.review > 0 ? ` · 错题本只复听 ${r.review} 题` : ''}</small>{tags}</>);
  }
  return (
    <li className="lr-row" data-day={r.day}>
      {date}
      <div className="lr-body">{body}</div>
      {right}
    </li>
  );
}

function List({ rows, since, streakAlive }: { rows: DayRow[]; since: string; streakAlive: boolean }) {
  const [shown, setShown] = useState(ROWS_STEP);
  return (
    <section className="card" aria-labelledby="ls-h" data-testid="lr-list">
      <div className="v2-section-h"><h2 id="ls-h">按天记录</h2><span>最新在上</span></div>
      <ul className="lr-list" style={{ listStyle: 'none' }}>
        {rows.slice(0, shown).map((r) => <Row key={r.day} r={r} since={since} streakAlive={streakAlive} />)}
      </ul>
      {rows.length > shown && (
        <button type="button" className="btn-secondary lr-more" onClick={() => setShown(shown + ROWS_STEP)}>显示更早的记录</button>
      )}
    </section>
  );
}

function EmptyState() {
  return (
    <>
      <div className="card lr-empty enter" data-testid="records-empty">
        <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} width={180} height={150} alt="" aria-hidden="true" />
        <div className="serif lr-empty-t">还没有学习记录</div>
        <p className="muted lr-empty-s">练完 1 套练听力或今日训练、<br />测 1 次听力，或错题本复听满 {REVIEW_CHECKIN_MIN} 题，<br />就会开始记录天数和正确率。</p>
        <Link to="/practice" className="btn-gradient press">去练听力</Link>
        <Link to="/test" className="btn-secondary">去测听力</Link>
      </div>
      <div className="lr-note"><Info /><span>记录只保存在这台设备上，换手机或清除数据后会重新开始。</span></div>
    </>
  );
}

export function Records() {
  const today = localDayKey();
  const state = useMemo(() => loadRecords(today), [today]);
  const { history } = useMemo(() => loadScoreHistory(), []);
  const empty = isEmptyRecords(state, history);
  const entry = entryState(state, history, today);
  const streak = computeStreak(state, today);
  const days = recentDays(state, today);
  const rows = useMemo(() => buildDayRows(state, history, today), [state, history, today]);
  const hasNone = days.some((d) => d.none);

  return (
    <Layout bare>
      <header className="app-header">
        <Back />
        <h1 className="page-title">学习记录</h1>
      </header>
      {empty ? (
        <EmptyState />
      ) : (
        <>
          <Banner entry={entry} todaySets={state.days[today]?.sets ?? 0} />
          {hasNone && (
            <div className="lr-note" data-testid="lr-first-open"><Info /><span><b>学习记录从这次更新开始。</b><br />之前练过的天数和套数没法补记，这里不会有。</span></div>
          )}
          <Week days={days} longest={streak.longest} total={streak.total} />
          <Bars days={days} since={state.since} today={today} />
          <Trend test={testTrend(history)} practice={practiceTrend(state)} />
          <List rows={rows} since={state.since} streakAlive={streak.current > 0} />
        </>
      )}
      <Link to="/report" className="btn-secondary" style={{ marginTop: 6 }}>返回能力报告</Link>
    </Layout>
  );
}
