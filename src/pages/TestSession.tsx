import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayCard, ProgressBar, ChoiceList, Chevron } from '../components/v2/V2';
import land1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import land2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import { InterferenceCard } from '../components/InterferenceCard';
import { SessionStatusBar } from '../components/SessionStatusBar';
import { testPapersForAudience, pickPaperByIndex } from '../data/papers';
import { getAudienceMeta, loadAudiencePack } from '../lib/audiencePrefs';
import { useListenSession } from '../hooks/useListenSession';
import { gradeAnswers, computeTestScore } from '../lib/scoring';
import { loadScoreHistory, saveScore } from '../lib/storage';
import { recordPaperRecords } from '../lib/wrongBook';
import { recordTestDone } from '../lib/records';
import { interferenceTimeLimitSec } from '../lib/interference';
import { lastTestedPaperId, pickNextTestPaperIndex } from '../lib/testRotation';
import { playSoundCheckTone } from '../lib/soundCheck';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';

export function TestSession() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const audience = loadAudiencePack();
  const audienceMeta = getAudienceMeta(audience);
  const testPapers = useMemo(() => testPapersForAudience(audience), [audience]);
  const history = useMemo(() => loadScoreHistory(), []);
  const isFirstTest = history.history.length === 0;
  const excludePaperId = params.get('exclude') ?? undefined;
  const rawP = params.get('p');

  const paperIndex = useMemo(() => {
    if (rawP !== null && rawP !== '') {
      const parsed = Number(rawP);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }
    return pickNextTestPaperIndex(testPapers, history.history, excludePaperId);
  }, [rawP, testPapers, history.history, excludePaperId]);

  const lastPaperId = useMemo(
    () => lastTestedPaperId(testPapers, history.history),
    [testPapers, history.history],
  );

  const paper = useMemo(() => pickPaperByIndex(paperIndex, audience), [paperIndex, audience]);

  const session = useListenSession({ paper, mode: 'test', enableCoach: false });
  const [soundCheckState, setSoundCheckState] = useState<'idle' | 'ok' | 'blocked'>('idle');

  const onSoundCheck = async () => {
    const ok = await playSoundCheckTone();
    setSoundCheckState(ok ? 'ok' : 'blocked');
  };

  const q = paper.questions[session.currentQ];
  const value = q ? session.answers[q.id] ?? '' : '';

  const commitAndGoResult = () => {
    const records = gradeAnswers(paper, session.answers);
    const baseScore = computeTestScore(paper, records, session.interferenceCorrect);
    const score = session.usedReadingFallback
      ? { ...baseScore, readingModeFallback: true }
      : baseScore;
    saveScore(score);
    // 错题本 (#16): silent bookkeeping; the test never reveals correctness.
    recordPaperRecords(paper, records, 'test');
    // 学习记录 (#18): a completed formal test counts as a check-in.
    recordTestDone();
    navigate('/test/result', {
      state: { score, records, paperId: paper.id },
      replace: true,
    });
  };

  // 正式测试中不提示对错：选完直接下一题，结果页再统一看。
  const onQuestionNext = () => {
    if (session.currentQ >= paper.questions.length - 1) {
      commitAndGoResult();
    } else {
      session.setCurrentQ(session.currentQ + 1);
    }
  };

  useSessionShortcuts({
    enabled: session.phase === 'ready' || session.phase === 'answering',
    choices: session.phase === 'answering' ? q?.choices : undefined,
    onSelectChoice:
      session.phase === 'answering' && q ? (choice) => session.setAnswer(q.id, choice) : undefined,
    onConfirm:
      session.phase === 'answering' && Boolean(value.trim()) ? onQuestionNext : undefined,
    onPlay: session.phase === 'ready' ? () => session.startPlay(false) : undefined,
    allowEnterInInput: session.phase === 'answering' && Boolean(value.trim()),
  });

  const activeIdx = testPapers.length ? paperIndex % testPapers.length : 0;

  return (
    <Layout
      title="测听力"
      confirmExit={session.phase !== 'ready'}
      exitMessage="正在正式测听力，离开后本次作答不会计分"
    >
      {session.phase !== 'answering' && session.phase !== 'interference' && (
        <>
          <SessionStatusBar
            phase={session.phase}
            withInterference={session.withInterference}
            showFeedback={false}
          />

          <div className="card" style={{ padding: '12px 16px' }}>
            <div className="audience-row-meta">
              <div className="muted">本次试卷</div>
              {session.phase === 'ready' && (
                <Link to="/settings" className="audience-inline-link" data-testid="test-audience-link">
                  {audienceMeta.label} · 切换 ›
                </Link>
              )}
            </div>
            <div style={{ fontWeight: 700 }}>{paper.title}</div>
            <div className="paper-chips" role="radiogroup" aria-label="选择试卷">
              {testPapers.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={i === activeIdx}
                  className={i === activeIdx ? 'paper-chip is-active' : 'paper-chip'}
                  disabled={session.phase !== 'ready'}
                  onClick={() => navigate(`/test?p=${i}`, { replace: true })}
                >
                  第 {i + 1} 套
                  {p.id === lastPaperId && (
                    <span className="paper-chip-recent" data-testid="paper-chip-recent">
                      上次刚测
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="test-fair-note" data-testid="test-fair-note">
              正式测评固定 1.0x 语速且关闭听中提示，以保证历次记忆分可比
            </div>
          </div>

          {session.phase === 'ready' && (
            <div
              className={`sound-check-card${isFirstTest && soundCheckState === 'idle' ? ' is-highlight' : ''}`}
              data-testid="sound-check-card"
            >
              <div className="sound-check-copy">
                <div className="sound-check-title">试听一下设备音量</div>
                <div className="sound-check-sub" role="status">
                  {soundCheckState === 'ok'
                    ? '已播放提示音，听到清脆两声即可开始测评'
                    : soundCheckState === 'blocked'
                      ? '当前设备音频受限，播报受阻时可改用限时默读'
                      : '播半秒提示音确认耳机/扬声器有声，不消耗「仅播放一次」机会'}
                </div>
              </div>
              <button
                type="button"
                className="sound-check-btn press"
                data-testid="sound-check-btn"
                onClick={onSoundCheck}
              >
                {soundCheckState === 'ok' ? '再试一次' : '测音量'}
              </button>
            </div>
          )}
        </>
      )}

      {(session.phase === 'ready' || session.phase === 'playing') && (
        <PlayCard
          playStatus={session.playStatus}
          progress={session.playProgress}
          phase={session.phase}
          playedOnce={session.playedOnce}
          onPlay={() => session.startPlay(false)}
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

      {session.phase === 'interference' && paper.interference && (
        <InterferenceCard
          prompt={paper.interference.prompt}
          task={paper.interference}
          value={session.interferenceInput}
          onChange={session.setInterferenceInput}
          onSubmit={session.submitInterference}
          timeLimitSec={interferenceTimeLimitSec(audience)}
        />
      )}

      {session.phase === 'answering' && q && (
        <>
          <ProgressBar index={session.currentQ} total={paper.questions.length} />
          <PlayCard phase="answering" playedOnce playStatus={session.playStatus} onPlay={() => {}} img1x={land1x} img2x={land2x} />
          <div className="v2-q-title">{q.prompt}</div>
          {q.choices ? (
            <ChoiceList question={q} value={value} onChange={(v) => session.setAnswer(q.id, v)} />
          ) : (
            <input className="input-field" value={value} placeholder="输入你的回答" aria-label={q.prompt} onChange={(e) => session.setAnswer(q.id, e.target.value)} />
          )}
          <button type="button" className="btn-gradient btn-cta press" disabled={!value.trim()} onClick={onQuestionNext}>
            {session.currentQ >= paper.questions.length - 1 ? '完成测试' : '下一题'}
            <Chevron />
          </button>
        </>
      )}
    </Layout>
  );
}
