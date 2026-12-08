import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayCard, Chevron } from '../components/v2/V2';
import { WrongBookEntry } from '../components/v2/WrongBookEntry';
import land1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import land2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import { InterferenceCard } from '../components/InterferenceCard';
import { QuestionCard } from '../components/QuestionCard';
import { SessionStatusBar } from '../components/SessionStatusBar';
import { CoachBar } from '../components/CoachBar';
import { CoachReviewCard } from '../components/CoachReviewCard';
import { getPaperById, LEVEL_LABEL } from '../data/papers';
import { useListenSession } from '../hooks/useListenSession';
import { gradeAnswers, summarizePractice, isAnswerCorrect } from '../lib/scoring';
import { recordDailyFinish } from '../lib/records';
import { recordQuestionResult, wrongBookCount, wrongBookHintForEvent } from '../lib/wrongBook';
import {
  loadOrCreateDailyPlan,
  markRoundDone,
  resetDailyPlanForRetry,
  type DailyPlan,
} from '../lib/dailyTraining';
import { loadPlaybackRate, savePlaybackRate, type PlaybackRate } from '../lib/playbackPrefs';
import { getAudienceMeta } from '../lib/audiencePrefs';
import { loadPracticedPaperIds } from '../lib/practiceProgress';
import { interferenceTimeLimitSec } from '../lib/interference';
import { loadPracticeInterferenceTimerEnabled } from '../lib/interferencePrefs';
import { loadActiveRecallEnabled } from '../lib/recallPrefs';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';

function RoundSession({
  plan,
  roundIndex,
  onRoundComplete,
  onActiveChange,
}: {
  plan: DailyPlan;
  roundIndex: number;
  onRoundComplete: (next: DailyPlan) => void;
  onActiveChange: (active: boolean) => void;
}) {
  const round = plan.rounds[roundIndex];
  const paper = useMemo(() => {
    const p = getPaperById(round.paperId);
    if (!p) throw new Error(`missing paper ${round.paperId}`);
    return p;
  }, [round.paperId]);

  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => loadPlaybackRate());
  const onPlaybackRateChange = (rate: PlaybackRate) => {
    setPlaybackRate(rate);
    savePlaybackRate(rate);
  };

  const session = useListenSession({
    paper,
    mode: 'practice',
    enableInterference: round.withInterference,
    playbackRate,
  });
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [wrongBookHint, setWrongBookHint] = useState<string | null>(null);
  const [roundFeedback, setRoundFeedback] = useState<string | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onActiveChange(session.phase !== 'ready');
    return () => onActiveChange(false);
  }, [session.phase, onActiveChange]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    },
    [],
  );

  const q = paper.questions[session.currentQ];
  const value = session.answers[q?.id] ?? '';
  const showPlayCard =
    session.phase === 'ready' || session.phase === 'playing' || session.phase === 'answering';

  const finishRound = () => {
    const records = gradeAnswers(paper, session.answers);
    const summary = summarizePractice(records);
    const replayNote =
      session.replayCount > 0 ? ` · 本轮重听 ${session.replayCount} 次` : '';
    setRoundFeedback(`本轮答对 ${summary.correct}/${summary.total} 题（不计分${replayNote}）`);
    const answered = records.filter((r) => !r.missed);
    const next = markRoundDone(plan, roundIndex, {
      answered: answered.length,
      correct: answered.filter((r) => r.correct).length,
    });
    // 学习记录 (#18): 1–2 rounds do not count; all 3 finished → 1 set + check-in.
    recordDailyFinish(next.rounds);
    // brief pause then parent advances
    advanceTimerRef.current = setTimeout(() => onRoundComplete(next), 800);
  };

  const activeRecall = useMemo(() => loadActiveRecallEnabled(), []);

  const onNext = (overrideValue?: string) => {
    const effective = typeof overrideValue === 'string' ? overrideValue : value;
    if (!feedbackMode) {
      if (q && effective.trim()) {
        const outcome = recordQuestionResult(
          paper,
          q,
          isAnswerCorrect(effective, q.answer),
          'daily',
          new Date(),
          { replayed: session.replayCount > 0 },
        );
        setWrongBookHint(wrongBookHintForEvent(outcome.event));
      }
      setFeedbackMode(true);
      return;
    }
    setFeedbackMode(false);
    setWrongBookHint(null);
    if (session.currentQ >= paper.questions.length - 1) {
      finishRound();
    } else {
      session.nextQuestion();
    }
  };

  useSessionShortcuts({
    enabled: session.phase === 'ready' || session.phase === 'answering',
    choices:
      session.phase === 'answering' && !feedbackMode && !activeRecall ? q?.choices : undefined,
    onSelectChoice:
      session.phase === 'answering' && !feedbackMode && q
        ? (choice) => session.setAnswer(q.id, choice)
        : undefined,
    onConfirm:
      session.phase === 'answering' && (feedbackMode || Boolean(value.trim()))
        ? () => onNext()
        : undefined,
    onPlay: session.phase === 'ready' ? () => session.startPlay(false) : undefined,
    allowEnterInInput: session.phase === 'answering' && !feedbackMode && Boolean(value.trim()),
  });

  return (
    <>
      <SessionStatusBar
        phase={session.phase}
        withInterference={session.withInterference}
        showFeedback={feedbackMode}
      />

      <div className="card daily-round-card enter" data-testid="daily-round-card">
        <div className="daily-round-meta">
          <span className="daily-round-pill">第 {roundIndex + 1}/3 轮</span>
          <span className="muted">
            {LEVEL_LABEL[paper.level]}
            {round.withInterference ? ' · 含抗干扰' : ' · 无抗干扰'}
          </span>
        </div>
        <div className="daily-round-title">{paper.title}</div>
      </div>

      {showPlayCard && (
        <PlayCard
          phase={session.phase === 'playing' ? 'playing' : session.phase}
          playedOnce={session.playedOnce}
          playStatus={session.playStatus}
          progress={session.playProgress}
          playbackRate={playbackRate}
          onPlaybackRateChange={onPlaybackRateChange}
          onPlay={() => session.startPlay(false)}
          onReplay={session.listenAgain}
          replaying={session.listeningAgain}
          audioFailed={session.audioFailed}
          onRetryAudio={session.retryPlay}
          onStartReading={session.startTimedReading}
          readingFallback={session.readingFallback}
          readingPassage={paper.passage}
          readingRemainingSec={session.readingRemainingSec}
          readingTotalSec={session.readingTotalSec}
          onFinishReading={session.finishTimedReading}
          img1x={land1x}
          img2x={land2x}
        />
      )}

      {(session.phase === 'ready' || session.phase === 'playing') && (
        <CoachBar
          visible={session.coachAllowed}
          enabled={session.coachEnabled}
          tip={session.phase === 'playing' ? session.coachTip : null}
          onToggle={session.setCoachEnabled}
        />
      )}

      {session.phase === 'coach_review' && (
        <CoachReviewCard
          tips={session.coachShownTips}
          onContinue={session.finishCoachReview}
          onSkip={session.finishCoachReview}
        />
      )}

      {session.phase === 'interference' && paper.interference && (
        <InterferenceCard
          prompt={paper.interference.prompt}
          task={paper.interference}
          value={session.interferenceInput}
          onChange={session.setInterferenceInput}
          onSubmit={session.submitInterference}
          timeLimitSec={
            loadPracticeInterferenceTimerEnabled()
              ? interferenceTimeLimitSec(plan.audience ?? 'general')
              : 0
          }
        />
      )}

      {session.phase === 'answering' && q && (
        <QuestionCard
          question={q}
          index={session.currentQ}
          total={paper.questions.length}
          value={value}
          onChange={(v) => session.setAnswer(q.id, v)}
          showFeedback={feedbackMode}
          isCorrect={isAnswerCorrect(value, q.answer)}
          feedbackSub={wrongBookHint}
          activeRecall={activeRecall}
          onNext={onNext}
        />
      )}

      {roundFeedback && (
        <div className="card daily-round-toast" role="status">
          {roundFeedback}
        </div>
      )}
    </>
  );
}

export function DailyTraining() {
  const [plan, setPlan] = useState<DailyPlan>(() => loadOrCreateDailyPlan());
  const [sessionKey, setSessionKey] = useState(0);
  const [roundActive, setRoundActive] = useState(false);

  const doneCount = plan.rounds.filter((r) => r.done).length;
  const activeIndex = plan.completed ? -1 : plan.rounds.findIndex((r) => !r.done);
  const pct = Math.round((doneCount / plan.rounds.length) * 100);
  const isCompleted = plan.completed || activeIndex < 0;

  const totals = plan.rounds.reduce(
    (acc, r) => ({
      answered: acc.answered + (r.answered ?? 0),
      correct: acc.correct + (r.correct ?? 0),
    }),
    { answered: 0, correct: 0 },
  );
  const wrongCount = isCompleted ? wrongBookCount() : 0;

  const onRoundComplete = (next: DailyPlan) => {
    setPlan(next);
    setSessionKey((k) => k + 1);
  };

  const onRetry = () => {
    const next = resetDailyPlanForRetry(plan, loadPracticedPaperIds());
    setPlan(next);
    setSessionKey((k) => k + 1);
  };

  return (
    <Layout
      title="今日训练"
      confirmExit={!isCompleted && roundActive}
      exitMessage="本轮今日训练尚未完成，离开后当前轮次进度不会保存"
    >
      <section className="card daily-progress enter" aria-label="今日进度" data-testid="daily-progress">
        <div className="daily-progress-hd">
          <div>
            <div className="daily-progress-t">
              今日进度 <strong>{doneCount}</strong>/{plan.rounds.length}
              {(plan.retryCount ?? 0) > 0 && (
                <span className="daily-retry-pill" data-testid="daily-retry-pill" style={{ marginLeft: 8 }}>
                  今日第 {(plan.retryCount ?? 0) + 1} 组加练
                </span>
              )}
            </div>
            <div className="muted">
              {plan.date} · {getAudienceMeta(plan.audience ?? 'general').label} · 不改正式分
            </div>
          </div>
          {isCompleted ? (
            <span className="daily-done-pill">已完成</span>
          ) : plan.tierLabel ? (
            <span className="daily-tier-pill" data-testid="daily-tier-pill">
              {plan.tierLabel}
            </span>
          ) : null}
        </div>

        {plan.tierNote && (
          <div className="daily-tier-note" data-testid="daily-tier-note">
            {plan.tierNote}
          </div>
        )}

        <div
          className="v2-progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={plan.rounds.length}
          aria-valuenow={doneCount}
          aria-label={`今日已完成 ${doneCount} 轮，共 ${plan.rounds.length} 轮`}
        >
          <div className="v2-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        <ol className="daily-rounds" aria-label="三轮安排">
          {plan.rounds.map((r, i) => {
            const state = r.done ? 'done' : i === activeIndex ? 'active' : 'todo';
            const scoreText =
              r.done && typeof r.answered === 'number' && r.answered > 0
                ? `${r.correct ?? 0}/${r.answered}`
                : r.done
                  ? '已完成'
                  : i === activeIndex
                    ? '进行中'
                    : '待开始';
            return (
              <li key={`${r.paperId}-${i}`} className={`daily-round-step is-${state}`}>
                <span className="daily-round-num">{i + 1}</span>
                <span className="daily-round-label">第 {i + 1} 轮</span>
                <span className="daily-round-state">{scoreText}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {isCompleted ? (
        <>
          <section className="card report-banner res-banner enter" data-testid="daily-done-banner">
            <img src={land1x} srcSet={`${land1x} 1x, ${land2x} 2x`} alt="" aria-hidden="true" />
            <div className="inner">
              <h2>今日训练已完成</h2>
              <div className="muted">今日已打卡 · 正式 Memory Score 未改动</div>
              {totals.answered > 0 && (
                <div className="sub">
                  三轮共答对 <strong>{totals.correct}</strong>/{totals.answered} 题
                </div>
              )}
            </div>
          </section>

          <WrongBookEntry count={wrongCount} className="enter" />

          <button type="button" className="btn-gradient btn-cta press" onClick={onRetry}>
            再练一组
            <Chevron />
          </button>
          <Link to="/" className="btn-secondary">
            返回首页
          </Link>
        </>
      ) : (
        <RoundSession
          key={`${plan.date}-${activeIndex}-${sessionKey}`}
          plan={plan}
          roundIndex={activeIndex}
          onRoundComplete={onRoundComplete}
          onActiveChange={setRoundActive}
        />
      )}
    </Layout>
  );
}
