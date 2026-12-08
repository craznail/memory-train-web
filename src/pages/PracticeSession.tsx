import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayCard } from '../components/v2/V2';
import land1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import land2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import { InterferenceCard } from '../components/InterferenceCard';
import { QuestionCard } from '../components/QuestionCard';
import { SessionStatusBar } from '../components/SessionStatusBar';
import { CoachBar } from '../components/CoachBar';
import { CoachReviewCard } from '../components/CoachReviewCard';
import { pickPaper, LEVEL_LABEL, papersByLevel } from '../data/papers';
import type { PaperLevel } from '../types';
import { useListenSession } from '../hooks/useListenSession';
import { gradeAnswers, summarizePractice, isAnswerCorrect } from '../lib/scoring';
import { recordQuestionResult } from '../lib/wrongBook';
import { recordPracticeSet } from '../lib/records';
import { loadPlaybackRate, savePlaybackRate, type PlaybackRate } from '../lib/playbackPrefs';
import {
  loadPracticedPaperIds,
  markPaperPracticed,
  pickFirstUnpracticed,
} from '../lib/practiceProgress';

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
  const raw = params.get('level') as PaperLevel | null;
  const level: PaperLevel = raw && LEVELS.includes(raw) ? raw : 'medium';
  const paperId = params.get('paper') ?? undefined;
  return (
    <PracticeRun
      key={`${level}:${paperId ?? ''}`}
      level={level}
      paperId={paperId}
      onLevel={(l) => setParams({ level: l }, { replace: true })}
      onPaper={(id) => setParams({ level, paper: id }, { replace: true })}
    />
  );
}

function PracticeRun({
  level,
  paperId,
  onLevel,
  onPaper,
}: {
  level: PaperLevel;
  paperId?: string;
  onLevel: (l: PaperLevel) => void;
  onPaper: (id: string) => void;
}) {
  const navigate = useNavigate();
  const papers = useMemo(() => papersByLevel(level), [level]);
  const practicedIds = useMemo(() => loadPracticedPaperIds(), []);
  const practicedSet = useMemo(() => new Set(practicedIds), [practicedIds]);
  const paper = useMemo(() => {
    if (paperId) {
      const found = papers.find((p) => p.id === paperId);
      if (found) return found;
    }
    return pickFirstUnpracticed(papers, practicedIds) ?? papers[0] ?? pickPaper(undefined, level);
  }, [papers, paperId, practicedIds, level]);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => loadPlaybackRate());
  const onPlaybackRateChange = (rate: PlaybackRate) => {
    setPlaybackRate(rate);
    savePlaybackRate(rate);
  };
  const session = useListenSession({
    paper,
    mode: 'practice',
    enableInterference: paper.withInterference,
    playbackRate,
  });
  const [feedbackMode, setFeedbackMode] = useState(false);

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
    markPaperPracticed(paper.id);
    navigate('/practice/end', {
      state: { summary, paperId: paper.id, records },
      replace: true,
    });
  };

  const onNext = () => {
    if (!feedbackMode) {
      // 错题本 (#16): the answer is revealed now, so it is recorded now (once per question).
      if (q && value.trim()) recordQuestionResult(paper, q, isAnswerCorrect(value, q.answer), 'practice');
      setFeedbackMode(true);
      return;
    }
    setFeedbackMode(false);
    if (session.currentQ >= paper.questions.length - 1) {
      finish();
    } else {
      session.nextQuestion();
    }
  };

  return (
    <Layout title="练听力">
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
        <div className="muted">练习材料（不计分） · {LEVEL_LABEL[paper.level]}</div>
        <div style={{ fontWeight: 700 }}>{paper.title}</div>
        <div className="paper-chips" role="radiogroup" aria-label="选择试卷" data-testid="paper-chips">
          {papers.map((p, i) => {
            const done = practicedSet.has(p.id);
            const active = p.id === paper.id;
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
          value={session.interferenceInput}
          onChange={session.setInterferenceInput}
          onSubmit={session.submitInterference}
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
          onNext={onNext}
        />
      )}
    </Layout>
  );
}
