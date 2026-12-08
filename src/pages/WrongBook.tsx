import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayCard, ProgressBar, ChoiceList, Chevron } from '../components/v2/V2';
import { CategoryIcon } from '../components/v2/ReportParts';
import { PassageTranscript } from '../components/v2/PassageTranscript';
import hero1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import hero2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import empty1x from '../assets/illustrations/elephant-empty@1x.webp';
import empty2x from '../assets/illustrations/elephant-empty@2x.webp';
import correct1x from '../assets/illustrations/elephant-correct@1x.webp';
import correct2x from '../assets/illustrations/elephant-correct@2x.webp';
import wrong1x from '../assets/illustrations/elephant-wrong@1x.webp';
import wrong2x from '../assets/illustrations/elephant-wrong@2x.webp';
import { isAnswerCorrect } from '../lib/scoring';
import { recordReviewAnswer } from '../lib/records';
import { playPassage, readingDurationSec, stopPlayback, type PlayStatus } from '../lib/audio';
import { estimateDurationMs } from '../lib/coach';
import { loadPlaybackRate, savePlaybackRate, type PlaybackRate } from '../lib/playbackPrefs';
import { loadActiveRecallEnabled, saveActiveRecallEnabled } from '../lib/recallPrefs';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';
import {
  MASTER_STREAK,
  WRONG_BOOK_CATEGORIES,
  countByCategory,
  feedbackCopy,
  groupByCategory,
  isReadyToMasterToday,
  loadResolvedWrongBook,
  localDayKey,
  readyToMasterCount,
  recordQuestionResult,
  replayCardPlayedOnce,
  wrongBookCount,
  type AnswerOutcome,
  type ResolvedWrongItem,
} from '../lib/wrongBook';
import type { QuestionCategory } from '../types';

const SOURCE_LABEL = { practice: '练听力', test: '测听力', daily: '今日训练' } as const;

function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="wb-back">
      <svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true"><path d="M6 1L1 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {children}
    </Link>
  );
}

function Progress({ n }: { n: number }) {
  return (
    <span className="wb-prog" aria-label={`答对 ${n}/${MASTER_STREAK}`}>
      <span aria-hidden="true">
        {Array.from({ length: MASTER_STREAK }, (_, i) => <i key={i} className={n > i ? 'on' : ''} />)}
      </span>
      <em>答对 {n}/{MASTER_STREAK}</em>
    </span>
  );
}

export function WrongBook() {
  const [params] = useSearchParams();
  const cat = params.get('cat');
  const qid = params.get('q');
  if (qid || cat) {
    const key = `${cat ?? ''}|${qid ?? ''}`;
    return <Replay key={key} cat={WRONG_BOOK_CATEGORIES.includes(cat as QuestionCategory) ? (cat as QuestionCategory) : null} qid={qid} />;
  }
  return <WrongBookList />;
}

function WrongBookList() {
  const today = localDayKey();
  const entries = loadResolvedWrongBook();
  const groups = groupByCategory(entries, today);
  const counts = countByCategory(entries);
  const readyCount = readyToMasterCount(entries, today);

  return (
    <Layout bare>
      <header className="app-header">
        <BackLink to="/">首页</BackLink>
        <h1 className="page-title">错题本</h1>
      </header>

      {entries.length === 0 ? (
        <>
          <div className="card report-empty wb-empty enter" data-testid="wrongbook-empty">
            <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} width={180} height={150} alt="" aria-hidden="true" />
            <div className="serif report-empty-t">还没有错题，继续保持</div>
            <p className="muted report-empty-s">今日训练、练听力和测听力里答错的题会自动收进来。<br />在不同的两天连续答对 2 次就移出。</p>
            <Link to="/practice" className="btn-gradient press">去练听力</Link>
          </div>
          <Link to="/" className="btn-secondary">返回首页</Link>
        </>
      ) : (
        <>
          <section className="card report-banner" aria-label="待复习">
            <img src={hero1x} srcSet={`${hero1x} 1x, ${hero2x} 2x`} alt="" aria-hidden="true" />
            <div className="inner">
              <h2>待复习</h2>
              <div className="muted">隔天连续答对 2 次，就移出</div>
              <div className="total" data-testid="wrongbook-total">
                <strong>{entries.length}</strong>
                <span>题</span>
              </div>
              {readyCount > 0 && (
                <div className="wb-ready-banner" data-testid="wb-ready-banner">
                  今天有 <b>{readyCount}</b> 题答对即可移出
                </div>
              )}
            </div>
          </section>

          <nav className="wb-chips" aria-label="按类别跳转">
            {WRONG_BOOK_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`wb-chip${counts[c] ? '' : ' is-zero'}`}
                onClick={() => document.getElementById(`wb-g-${c}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}
              >
                <span>{c}</span>
                <b>{counts[c]}</b>
              </button>
            ))}
          </nav>

          {groups.map((g) => (
            <section key={g.category} className="wb-group" id={`wb-g-${g.category}`} aria-labelledby={`wb-h-${g.category}`}>
              <div className="wb-group-hd">
                <CategoryIcon category={g.category} size={34} />
                <h2 id={`wb-h-${g.category}`}>{g.category}</h2>
                <span className="wb-count">{g.entries.length} 题</span>
                <Link to={`/wrongbook?cat=${encodeURIComponent(g.category)}`} className="wb-review">
                  复习本类
                  <Chevron />
                </Link>
              </div>
              {g.entries.map((e) => {
                const ready = isReadyToMasterToday(e.item, today);
                return (
                  <Link key={e.item.questionId} to={`/wrongbook?q=${encodeURIComponent(e.item.questionId)}`} className="card wb-item press">
                    <span className="wb-item-body">
                      <span className="wb-meta">{e.paper.title} · {SOURCE_LABEL[e.item.source]}</span>
                      <span className="wb-stem">{e.question.prompt}</span>
                      <span className="wb-prog-row">
                        <Progress n={e.item.streak} />
                        {ready && (
                          <span className="wb-ready-tag" data-testid="wb-ready-tag">
                            今日可移出
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="wb-chev" aria-hidden="true"><Chevron /></span>
                  </Link>
                );
              })}
            </section>
          ))}
          <Link to="/" className="btn-secondary" style={{ marginTop: 6 }}>返回首页</Link>
        </>
      )}
    </Layout>
  );
}

function Replay({ cat, qid }: { cat: QuestionCategory | null; qid: string | null }) {
  const navigate = useNavigate();
  // Snapshot the queue once: items mastered during this review must not shift the list under the user.
  const queue = useMemo<ResolvedWrongItem[]>(() => {
    const all = loadResolvedWrongBook();
    if (qid) return all.filter((e) => e.item.questionId === qid);
    return groupByCategory(all).find((g) => g.category === cat)?.entries ?? [];
  }, [cat, qid]);
  const [idx, setIdx] = useState(0);
  const entry = queue[idx];

  if (!entry) {
    return (
      <Layout bare>
        <header className="app-header">
          <BackLink to="/wrongbook">错题本</BackLink>
          <h1 className="page-title">错题回放</h1>
        </header>
        <div className="card report-empty wb-empty enter" data-testid="wrongbook-replay-empty">
          <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} width={180} height={150} alt="" aria-hidden="true" />
          <div className="serif report-empty-t">这道题已不在错题本里</div>
          <p className="muted report-empty-s">回到错题本看看还有哪些题要复习。</p>
          <Link to="/wrongbook" className="btn-gradient press">回到错题本</Link>
        </div>
      </Layout>
    );
  }

  const isLast = idx >= queue.length - 1;
  return (
    <ReplayQuestion
      key={entry.item.questionId}
      entry={entry}
      label={cat ? `${entry.item.category} · 复习本类` : `${entry.item.category} · 单题复习`}
      position={cat ? { index: idx, total: queue.length } : null}
      isLast={isLast}
      onNext={() => (isLast ? navigate('/wrongbook') : setIdx(idx + 1))}
    />
  );
}

function usePassagePlayer(text: string, audioUrl: string | undefined, playbackRate: PlaybackRate) {
  const [playedOnce, setPlayedOnce] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<PlayStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [audioFailed, setAudioFailed] = useState(false);
  const [readingFallback, setReadingFallback] = useState(false);
  const [readingTotalSec, setReadingTotalSec] = useState(0);
  const [readingRemainingSec, setReadingRemainingSec] = useState(0);
  const readingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearReadingTimer = () => {
    if (readingTimerRef.current) {
      clearInterval(readingTimerRef.current);
      readingTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      stopPlayback();
      clearReadingTimer();
    },
    [],
  );

  const play = (isRetry = false) => {
    if (playing) return;
    clearReadingTimer();
    if (playedOnce && !isRetry) {
      setReplayCount((c) => c + 1);
    }
    setAudioFailed(false);
    setReadingFallback(false);
    setPlaying(true);
    setStatus('loading');
    setProgress(0);
    playPassage({
      text,
      audioUrl,
      estimatedDurationMs: estimateDurationMs(text),
      playbackRate,
      onStatus: setStatus,
      onProgress: setProgress,
      onFallbackRequired: () => {
        setPlaying(false);
        setAudioFailed(true);
      },
      onEnd: () => {
        setProgress(1);
        setPlaying(false);
        setAudioFailed(false);
        setPlayedOnce(true);
      },
    });
  };

  const finishTimedReading = () => {
    clearReadingTimer();
    setReadingFallback(false);
    setAudioFailed(false);
    setPlaying(false);
    setStatus('ended');
    setProgress(1);
    setPlayedOnce(true);
  };

  const startTimedReading = () => {
    stopPlayback();
    clearReadingTimer();
    const total = readingDurationSec(text);
    setAudioFailed(false);
    setPlaying(false);
    setReadingFallback(true);
    setReadingTotalSec(total);
    setReadingRemainingSec(total);

    const endAt = Date.now() + total * 1000;
    readingTimerRef.current = setInterval(() => {
      const leftMs = endAt - Date.now();
      if (leftMs <= 0) {
        finishTimedReading();
      } else {
        setReadingRemainingSec(Math.ceil(leftMs / 1000));
      }
    }, 200);
  };

  return {
    playedOnce,
    replayCount,
    playing,
    status,
    progress,
    audioFailed,
    readingFallback,
    readingTotalSec,
    readingRemainingSec,
    play,
    startTimedReading,
    finishTimedReading,
  };
}

interface Result {
  outcome: AnswerOutcome;
  correct: boolean;
  remaining: number;
}

function ReplayQuestion({
  entry,
  label,
  position,
  isLast,
  onNext,
}: {
  entry: ResolvedWrongItem;
  label: string;
  position: { index: number; total: number } | null;
  isLast: boolean;
  onNext: () => void;
}) {
  const { item, paper, question: q } = entry;
  const [value, setValue] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => loadPlaybackRate());
  const [activeRecall, setActiveRecall] = useState<boolean>(() => loadActiveRecallEnabled());
  const [recallMode, setRecallMode] = useState<'recall' | 'choices' | 'self-check'>('recall');
  const onPlaybackRateChange = (rate: PlaybackRate) => {
    setPlaybackRate(rate);
    savePlaybackRate(rate);
  };
  const onToggleActiveRecall = () => {
    const next = !activeRecall;
    setActiveRecall(next);
    saveActiveRecallEnabled(next);
    if (next) setRecallMode('recall');
  };
  const player = usePassagePlayer(paper.passage, paper.audioUrl, playbackRate);
  const statusRef = useRef<HTMLDivElement>(null);

  const submit = (overrideValue?: string) => {
    const effective = typeof overrideValue === 'string' ? overrideValue : value;
    if (result || !effective.trim()) return;
    const correct = isAnswerCorrect(effective, q.answer);
    const outcome = recordQuestionResult(paper, q, correct, 'review', new Date(), {
      replayed: player.replayCount > 0,
    });
    // 学习记录 (#18): replayed questions add up within the day (3 distinct = check-in).
    recordReviewAnswer(q.id);
    setResult({ outcome, correct, remaining: wrongBookCount() });
  };
  useEffect(() => {
    if (result) statusRef.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  const useRecallFlow = Boolean(activeRecall && q.choices && !result);
  const showingChoices = Boolean(q.choices && !result && (!useRecallFlow || recallMode === 'choices'));

  useSessionShortcuts({
    enabled: true,
    choices: showingChoices ? q.choices : undefined,
    onSelectChoice: showingChoices ? setValue : undefined,
    onConfirm: result ? onNext : value.trim() ? () => submit() : undefined,
    onPlay: !player.playing && !result ? () => player.play(false) : undefined,
    allowEnterInInput: !result && Boolean(value.trim()),
  });

  const n = result ? (result.outcome.event === 'mastered' ? MASTER_STREAK : result.outcome.item?.streak ?? 0) : item.streak;
  const copy = result ? feedbackCopy(result.outcome.event, result.correct, q.answer) : null;

  return (
    <Layout bare>
      <header className="app-header">
        <BackLink to="/wrongbook">错题本</BackLink>
        <h1 className="page-title">错题回放</h1>
      </header>

      <section className="card wb-info" aria-label="题目来源">
        <CategoryIcon category={item.category} size={38} />
        <span className="wb-info-body">
          <strong>{label}</strong>
          <span className="wb-meta">{paper.title} · {SOURCE_LABEL[item.source]}</span>
        </span>
        <Progress n={n} />
      </section>

      {position && <ProgressBar index={position.index} total={position.total} />}

      <PlayCard
        phase={player.playing ? 'playing' : 'answering'}
        playedOnce={replayCardPlayedOnce(player.playedOnce, !!result)}
        playStatus={player.status}
        progress={player.progress}
        playbackRate={playbackRate}
        onPlaybackRateChange={onPlaybackRateChange}
        onPlay={() => player.play(false)}
        onReplay={() => player.play(false)}
        replaying={player.playing}
        audioFailed={player.audioFailed}
        onRetryAudio={() => player.play(true)}
        onStartReading={player.startTimedReading}
        readingFallback={player.readingFallback}
        readingPassage={paper.passage}
        readingRemainingSec={player.readingRemainingSec}
        readingTotalSec={player.readingTotalSec}
        onFinishReading={player.finishTimedReading}
        img1x={hero1x}
        img2x={hero2x}
      />

      <div className="wb-q-header">
        <div className="v2-q-title">{q.prompt}</div>
        {q.choices && !result && (
          <button
            type="button"
            role="switch"
            aria-checked={activeRecall}
            className={`recall-chip${activeRecall ? ' is-on' : ''}`}
            onClick={onToggleActiveRecall}
            data-testid="wrongbook-active-recall-toggle"
          >
            主动回忆：{activeRecall ? '开' : '关'}
          </button>
        )}
      </div>

      {result ? (
        q.choices ? (
          <div className="stack" style={{ gap: 10 }} role="radiogroup" aria-label={q.prompt}>
            {q.choices.map((c, i) => {
              const isAns = c === q.answer;
              const isSel = c === value;
              const cls = isAns ? ' is-correct' : isSel ? ' is-wrong' : '';
              return (
                <div key={c} className={`opt-v2 is-locked${cls}`} role="radio" aria-checked={isSel} aria-disabled="true">
                  <span className="letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
                  <span>{c}</span>
                  {isAns ? <span className="tag">✓ 正确答案</span> : isSel ? <span className="tag">✗ 你的选择</span> : null}
                </div>
              );
            })}
          </div>
        ) : (
          <input className="input-field" value={value} disabled aria-label={q.prompt} readOnly />
        )
      ) : useRecallFlow && recallMode === 'recall' ? (
        <div className="card stack active-recall-box" style={{ gap: 10 }} data-testid="wb-active-recall-box">
          <div className="active-recall-hint">
            主动回忆模式已开启：先不看选项，凭记忆输入或回想答案
          </div>
          <input
            className="input-field"
            value={value}
            placeholder="输入你记到的关键词（或点击下方展开选项核对）"
            aria-label={q.prompt}
            onChange={(e) => setValue(e.target.value)}
          />
          <div className="active-recall-actions">
            <button
              type="button"
              className="btn-secondary active-recall-btn"
              onClick={() => {
                if (q.choices && value && !q.choices.includes(value)) setValue('');
                setRecallMode('choices');
              }}
            >
              我想好了，展开选项核对
            </button>
            <button
              type="button"
              className="active-recall-link"
              onClick={() => setRecallMode('self-check')}
            >
              直接看答案自评
            </button>
          </div>
        </div>
      ) : useRecallFlow && recallMode === 'self-check' ? (
        <div className="card stack active-recall-self" style={{ gap: 10 }}>
          <div className="active-recall-ans">
            <span className="muted">参考答案</span>
            <strong>{q.answer}</strong>
          </div>
          <div className="btn-pair">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setValue(q.answer);
                submit(q.answer);
              }}
            >
              我记住了
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setValue('（自评未记住）');
                submit('（自评未记住）');
              }}
            >
              没记住
            </button>
          </div>
          <button
            type="button"
            className="active-recall-link"
            onClick={() => setRecallMode('choices')}
          >
            改为展开四个选项作答
          </button>
        </div>
      ) : q.choices ? (
        <ChoiceList question={q} value={value} onChange={setValue} />
      ) : (
        <input className="input-field" value={value} placeholder="输入你的回答" aria-label={q.prompt} onChange={(e) => setValue(e.target.value)} />
      )}

      {result && copy ? (
        <>
          <div ref={statusRef} className={`feedback ${result.correct ? 'feedback--ok' : 'feedback--bad'}`} role="status" data-testid="wrongbook-feedback" data-event={result.outcome.event}>
            <img
              src={result.correct ? correct1x : wrong1x}
              srcSet={result.correct ? `${correct1x} 1x, ${correct2x} 2x` : `${wrong1x} 1x, ${wrong2x} 2x`}
              width={64}
              height={64}
              alt=""
              aria-hidden="true"
            />
            <span className="feedback-text">
              {copy.title}
              {copy.sub && <span className="feedback-sub">{copy.sub}</span>}
            </span>
          </div>
          {result.outcome.event === 'mastered' && (
            <div className="wb-toast" role="status">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#8FE3A2" /><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#2B1A12" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              已移出错题本，还剩 {result.remaining} 题
            </div>
          )}
          <PassageTranscript passage={paper.passage} highlights={[q.answer]} label="核对听力原文" />
          <button type="button" className="btn-gradient btn-cta press" onClick={onNext}>
            {isLast ? '完成' : '下一题'}
            {!isLast && <Chevron />}
          </button>
        </>
      ) : !(useRecallFlow && recallMode === 'self-check') ? (
        <button type="button" className="btn-gradient btn-cta press" disabled={!value.trim()} onClick={() => submit()}>
          {useRecallFlow && recallMode === 'recall' ? '提交回忆答案' : '提交答案'}
          <Chevron />
        </button>
      ) : null}
    </Layout>
  );
}
