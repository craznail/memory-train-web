import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayCard } from '../components/v2/V2';
import land1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import land2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import { InterferenceCard } from '../components/InterferenceCard';
import { QuestionCard } from '../components/QuestionCard';
import { SessionStatusBar } from '../components/SessionStatusBar';
import { CoachBar } from '../components/CoachBar';
import { CoachReviewCard } from '../components/CoachReviewCard';
import { pickPaper, LEVEL_LABEL, papersByLevelForAudience } from '../data/papers';
import type { PaperLevel } from '../types';
import { useListenSession } from '../hooks/useListenSession';
import { gradeAnswers, summarizePractice, isAnswerCorrect } from '../lib/scoring';
import { recordQuestionResult, wrongBookHintForEvent } from '../lib/wrongBook';
import { recordPracticeSet } from '../lib/records';
import { loadPlaybackRate, savePlaybackRate, type PlaybackRate } from '../lib/playbackPrefs';
import { getAudienceMeta, loadAudiencePack, type AudiencePack } from '../lib/audiencePrefs';
import {
  loadPracticedPaperIds,
  markPaperPracticed,
  pickFirstUnpracticed,
} from '../lib/practiceProgress';
import {
  createVariantSeed,
  generateVariantPaper,
  isVariantPaperId,
} from '../lib/variantPaper';
import { interferenceTimeLimitSec } from '../lib/interference';
import { loadPracticeInterferenceTimerEnabled } from '../lib/interferencePrefs';
import { loadActiveRecallEnabled, saveActiveRecallEnabled } from '../lib/recallPrefs';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';

const LEVELS: PaperLevel[] = ['easy', 'medium', 'hard'];

function LockIcon() {
  return (
    <svg className="level-lock" width="11" height="13" viewBox="0 0 12 14" aria-hidden="true">
      <rect x="1.5" y="6" width="9" height="7" rx="1.6" fill="currentColor" />
      <path d="M3.6 6V4.4a2.4 2.4 0 0 1 4.8 0V6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function PracticeSession() {
  const [params, setParams] = useSearchParams();
  const audience = loadAudiencePack();
  const raw = params.get('level') as PaperLevel | null;
  const level: PaperLevel = raw && LEVELS.includes(raw) ? raw : 'medium';
  const paperId = params.get('paper') ?? undefined;
  const isVariant = params.get('mode') === 'variant';
  const rawSeed = Number(params.get('seed'));
  const variantSeed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 100001;

  return (
    <PracticeRun
      key={isVariant ? `variant:${audience}:${level}:${variantSeed}` : `${audience}:${level}:${paperId ?? ''}`}
      audience={audience}
      level={level}
      paperId={paperId}
      isVariant={isVariant}
      variantSeed={variantSeed}
      onLevel={(l) =>
        isVariant
          ? setParams({ level: l, mode: 'variant', seed: String(createVariantSeed(variantSeed)) }, { replace: true })
          : setParams({ level: l }, { replace: true })
      }
      onPaper={(id) => setParams({ level, paper: id }, { replace: true })}
      onNewVariant={() =>
        setParams({ level, mode: 'variant', seed: String(createVariantSeed(variantSeed)) }, { replace: true })
      }
    />
  );
}

function PracticeRun({
  audience,
  level,
  paperId,
  isVariant,
  variantSeed,
  onLevel,
  onPaper,
  onNewVariant,
}: {
  audience: AudiencePack;
  level: PaperLevel;
  paperId?: string;
  isVariant: boolean;
  variantSeed: number;
  onLevel: (l: PaperLevel) => void;
  onPaper: (id: string) => void;
  onNewVariant: () => void;
}) {
  const navigate = useNavigate();
  const audienceMeta = getAudienceMeta(audience);
  const papers = useMemo(() => papersByLevelForAudience(level, audience), [level, audience]);
  const practicedIds = useMemo(() => loadPracticedPaperIds(), []);
  const practicedSet = useMemo(() => new Set(practicedIds), [practicedIds]);
  const paper = useMemo(() => {
    if (isVariant) {
      return generateVariantPaper(level, variantSeed, audience);
    }
    if (paperId) {
      const found = papers.find((p) => p.id === paperId);
      if (found) return found;
    }
    return pickFirstUnpracticed(papers, practicedIds) ?? papers[0] ?? pickPaper(undefined, level, audience);
  }, [isVariant, variantSeed, audience, papers, paperId, practicedIds, level]);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => loadPlaybackRate());
  const onPlaybackRateChange = (rate: PlaybackRate) => {
    setPlaybackRate(rate);
    savePlaybackRate(rate);
  };
  const [activeRecall, setActiveRecall] = useState<boolean>(() => loadActiveRecallEnabled());
  const onToggleActiveRecall = () => {
    const next = !activeRecall;
    setActiveRecall(next);
    saveActiveRecallEnabled(next);
  };
  const session = useListenSession({
    paper,
    mode: 'practice',
    enableInterference: paper.withInterference,
    playbackRate,
  });
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [wrongBookHint, setWrongBookHint] = useState<string | null>(null);

  /** Difficulty is chosen before listening; locked (grey) once playback starts. */
  const locked = session.phase !== 'ready';
  const showPlayCard =
    session.phase === 'ready' || session.phase === 'playing' || session.phase === 'answering';

  const q = paper.questions[session.currentQ];
  const value = session.answers[q?.id] ?? '';

  const finish = () => {
    const records = gradeAnswers(paper, session.answers);
    const summary = summarizePractice(records);
    // 学习记录 (#18): only a fully finished set is counted.
    recordPracticeSet(records);
    if (!isVariantPaperId(paper.id)) {
      markPaperPracticed(paper.id);
    }
    navigate('/practice/end', {
      state: { summary, paperId: paper.id, records, replayCount: session.replayCount },
      replace: true,
    });
  };

  const onNext = (overrideValue?: string) => {
    const effective = typeof overrideValue === 'string' ? overrideValue : value;
    if (!feedbackMode) {
      // 错题本 (#16) + REQ-12: record answer once on reveal, passing whether user replayed.
      if (q && effective.trim()) {
        const outcome = recordQuestionResult(
          paper,
          q,
          isAnswerCorrect(effective, q.answer),
          'practice',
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
      finish();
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
    <Layout
      title="练听力"
      confirmExit={locked}
      exitMessage="本套练习尚未完成，离开后本轮进度不会保存"
    >
      <SessionStatusBar
        phase={session.phase}
        withInterference={session.withInterference}
        showFeedback={feedbackMode}
      />

      <div
        className={locked ? 'level-switch is-locked' : 'level-switch'}
        role="radiogroup"
        aria-label="难度"
        data-testid="level-switch"
      >
        {LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={l === paper.level}
            className={l === paper.level ? 'level-seg is-active' : 'level-seg'}
            disabled={locked}
            onClick={() => onLevel(l)}
          >
            {locked && l === paper.level && <LockIcon />}
            {LEVEL_LABEL[l]}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: '12px 16px' }}>
        <div className="audience-row-meta">
          <div className="muted">
            {isVariant ? `动态变式题（TTS 朗读 · 不计分）` : `练习材料（不计分）`} · {LEVEL_LABEL[paper.level]}
          </div>
          {!locked && (
            <Link to="/settings" className="audience-inline-link" data-testid="practice-audience-link">
              {audienceMeta.label} · 切换 ›
            </Link>
          )}
        </div>
        <div style={{ fontWeight: 700 }}>{paper.title}</div>
        <div className="paper-chips" role="radiogroup" aria-label="选择试卷" data-testid="paper-chips">
          {papers.map((p, i) => {
            const done = practicedSet.has(p.id);
            const active = !isVariant && p.id === paper.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`paper-chip${active ? ' is-active' : ''}${done ? ' is-done' : ''}`}
                disabled={locked}
                onClick={() => onPaper(p.id)}
              >
                第 {i + 1} 套
                {done && (
                  <span className="paper-chip-done" aria-label="已练">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="variant-bar" data-testid="variant-bar">
          <button
            type="button"
            className={isVariant ? 'variant-btn is-active' : 'variant-btn'}
            disabled={locked}
            onClick={onNewVariant}
            data-testid="variant-trigger"
          >
            {isVariant ? '换一道随机变式题' : '随机生成新变式题（无限题库）'}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={activeRecall}
            className={`recall-chip${activeRecall ? ' is-on' : ''}`}
            onClick={onToggleActiveRecall}
            data-testid="practice-active-recall-toggle"
          >
            主动回忆：{activeRecall ? '开' : '关'}
          </button>
        </div>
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
            loadPracticeInterferenceTimerEnabled() ? interferenceTimeLimitSec(audience) : 0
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
    </Layout>
  );
}
