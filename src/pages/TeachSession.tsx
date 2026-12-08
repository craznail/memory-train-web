import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { PlayOnceBar } from '../components/PlayOnceBar';
import { QuestionCard } from '../components/QuestionCard';
import { GroupingHintPanel } from '../components/GroupingHintPanel';
import { MethodHintPanel } from '../components/MethodHintPanel';
import { PalaceRouteCard } from '../components/PalaceRouteCard';
import { StepDots, PlayCard, Chevron } from '../components/v2/V2';
import { PalaceExplainer } from '../components/v2/PalaceExplainer';
import hero1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import hero2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import empty1x from '../assets/illustrations/elephant-empty@1x.webp';
import empty2x from '../assets/illustrations/elephant-empty@2x.webp';
import correct1x from '../assets/illustrations/elephant-correct@1x.webp';
import correct2x from '../assets/illustrations/elephant-correct@2x.webp';
import { getMethod } from '../data/methods';
import { useListenSession } from '../hooks/useListenSession';
import { getAudienceMeta, loadAudiencePack } from '../lib/audiencePrefs';
import { pickTeachPapers } from '../lib/teachPapers';
import { loadConfirmedScenes, placeConfirmedImage, imageUrlForPeg } from '../lib/confirmedScenes';
import { loadPalaceRoute } from '../lib/palaceRoute';
import { useDisplayScenes } from '../hooks/useDisplayScenes';
import { gradeAnswers, summarizePractice, isAnswerCorrect } from '../lib/scoring';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';
import type { PracticeSummary } from '../types';

const STEPS = ['盲听', '讲解', '新材料用方法', '对比'] as const;

/** 对比第 4 步：只有提升才显示箭头和 +N；持平或下降用鼓励文案。 */
function compareCase(blind: number, after: number): 'improved' | 'flat' {
  return after > blind ? 'improved' : 'flat';
}

export function CompareColumns({ blind, after }: { blind: PracticeSummary | null; after: PracticeSummary | null }) {
  const total = after?.total ?? blind?.total ?? 5;
  const b = blind?.correct ?? 0;
  const a = after?.correct ?? 0;
  const delta = a - b;
  if (compareCase(b, a) === 'flat') {
    // 持平/下降：同样左右两栏，右栏换成闭眼听的小象，中间不放箭头
    return (
      <div className="stack" style={{ gap: 10 }} data-testid="compare" data-case="flat">
        <div className="cmp-grid">
          <div className="cmp-col">
            <span className="tag">盲听</span>
            <span className="num"><strong>{b}</strong><span>/{total}</span></span>
            <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} alt="" aria-hidden="true" />
          </div>
          <div className="cmp-gap" aria-hidden="true" />
          <div className="cmp-col after">
            <span className="tag">用方法后</span>
            <span className="num"><strong>{a}</strong><span>/{total}</span></span>
            <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} alt="" aria-hidden="true" data-pose="listen" />
          </div>
        </div>
        <p className="cmp-encourage">方法要多练几次才顺手</p>
      </div>
    );
  }
  return (
    <div className="cmp-grid" data-testid="compare" data-case="improved">
      <div className="cmp-col">
        <span className="tag">盲听</span>
        <span className="num"><strong>{b}</strong><span>/{total}</span></span>
        <img src={empty1x} srcSet={`${empty1x} 1x, ${empty2x} 2x`} alt="" aria-hidden="true" />
      </div>
      <div className="cmp-delta" aria-label={`提升 ${delta} 题`}>
        <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><path d="M2 11h22M17 4l8 7-8 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>+{delta}</span>
      </div>
      <div className="cmp-col after">
        <span className="tag">用方法后</span>
        <span className="num"><strong>{a}</strong><span>/{total}</span></span>
        <img src={correct1x} srcSet={`${correct1x} 1x, ${correct2x} 2x`} alt="" aria-hidden="true" />
      </div>
    </div>
  );
}

export function TeachSession() {
  const { methodId = 'chunking' } = useParams();
  const method = getMethod(methodId);
  const audience = useMemo(() => loadAudiencePack(), []);
  const audienceMeta = getAudienceMeta(audience);

  const { blindPaper, replayPaper } = useMemo(
    () => pickTeachPapers(methodId, audience),
    [methodId, audience],
  );
  const session = useListenSession({
    paper: blindPaper,
    replayPaper,
    mode: 'teach',
    enableInterference: false,
  });

  const [blindSummary, setBlindSummary] = useState<PracticeSummary | null>(null);
  const [afterSummary, setAfterSummary] = useState<PracticeSummary | null>(null);
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [answeringPass, setAnsweringPass] = useState<'blind' | 'after'>('blind');
  const [storedScenes] = useState(() => loadConfirmedScenes());
  const confirmedScenes = useDisplayScenes(storedScenes);
  const [scenePlacements, setScenePlacements] = useState<Record<string, string>>({});
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const palacePegs = useMemo(
    () =>
      method?.id === 'palace'
        ? loadPalaceRoute().map((site) => ({ id: site.id, slip: site.name }))
        : [],
    [method],
  );
  const placeScene = (pegId: string, sceneId: string) => {
    setScenePlacements((prev) =>
      placeConfirmedImage(
        prev,
        pegId,
        sceneId,
        confirmedScenes.map((s) => s.id),
      ),
    );
    setSelectedSceneId(null);
  };

  const activePaper = answeringPass === 'after' ? replayPaper : blindPaper;
  const q = activePaper.questions[session.currentQ];
  const value = session.answers[q?.id] ?? '';

  const finishAnswering = () => {
    const records = gradeAnswers(activePaper, session.answers);
    const summary = summarizePractice(records);
    if (answeringPass === 'blind') {
      setBlindSummary(summary);
      session.recordBlindHint(Math.round((summary.correct / summary.total) * 100));
      session.goExplain();
    } else {
      setAfterSummary(summary);
      session.goCompare();
    }
    setFeedbackMode(false);
  };

  const onQuestionNext = () => {
    if (!feedbackMode) {
      setFeedbackMode(true);
      return;
    }
    setFeedbackMode(false);
    if (session.currentQ >= activePaper.questions.length - 1) {
      finishAnswering();
    } else {
      session.nextQuestion();
    }
  };

  const methodReady = Boolean(method && method.status === 'ready');

  useSessionShortcuts({
    enabled:
      methodReady &&
      (session.phase === 'ready' ||
        session.phase === 'replay_ready' ||
        session.phase === 'answering'),
    choices: session.phase === 'answering' && !feedbackMode ? q?.choices : undefined,
    onSelectChoice:
      session.phase === 'answering' && !feedbackMode && q
        ? (choice) => session.setAnswer(q.id, choice)
        : undefined,
    onConfirm:
      session.phase === 'answering' && (feedbackMode || Boolean(value.trim()))
        ? onQuestionNext
        : undefined,
    onPlay:
      session.phase === 'ready'
        ? () => {
            setAnsweringPass('blind');
            session.startPlay(false);
          }
        : session.phase === 'replay_ready'
          ? () => {
              setAnsweringPass('after');
              session.startReplay();
            }
          : undefined,
    allowEnterInInput: session.phase === 'answering' && !feedbackMode && Boolean(value.trim()),
  });

  if (!method || method.status !== 'ready') {
    return <Navigate to="/methods" replace />;
  }

  const stepIndex =
    session.phase === 'ready' ||
    session.phase === 'playing' ||
    (session.phase === 'answering' && answeringPass === 'blind') ||
    session.phase === 'played'
      ? 0
      : session.phase === 'explain'
        ? 1
        : session.phase === 'replay_ready' ||
            session.phase === 'replaying' ||
            (session.phase === 'answering' && answeringPass === 'after')
          ? 2
          : 3;

  const isChunking = method.id === 'chunking';

  const sessionActive = session.phase !== 'ready' && session.phase !== 'compare';

  return (
    <Layout
      title={method.title}
      confirmExit={sessionActive}
      exitMessage="方法教学尚未走完，离开后当前进度会重置"
    >
      <StepDots steps={STEPS} active={stepIndex} />
      <p className="muted" style={{ textAlign: 'center', marginTop: -4 }}>教学流程不计正式分</p>

      {(session.phase === 'ready' || session.phase === 'playing') && (
        <>
          <div className="card">
            <div className="audience-row-meta" style={{ marginBottom: 6 }}>
              <span className="muted" data-testid="teach-audience-badge">
                当前题库：{audienceMeta.label} · {blindPaper.title}
              </span>
              {session.phase === 'ready' && (
                <Link to="/settings" className="audience-inline-link" data-testid="teach-audience-link">
                  切换 ›
                </Link>
              )}
            </div>
            <p style={{ fontWeight: 600 }}>第一步：盲听</p>
            <p className="muted" style={{ marginTop: 6 }}>
              先不看任何提示，听一遍材料，然后回答具体问题。
            </p>
          </div>
          <PlayCard
            playStatus={session.playStatus}
            progress={session.playProgress}
            phase={session.phase}
            playedOnce={session.playedOnce}
            onPlay={() => {
              setAnsweringPass('blind');
              session.startPlay(false);
            }}
            audioFailed={session.audioFailed}
            onRetryAudio={session.retryPlay}
            onStartReading={session.startTimedReading}
            readingFallback={session.readingFallback}
            readingPassage={blindPaper.passage}
            readingRemainingSec={session.readingRemainingSec}
            readingTotalSec={session.readingTotalSec}
            onFinishReading={session.finishTimedReading}
            img1x={hero1x}
            img2x={hero2x}
            note="盲听阶段不会显示方法提示"
          />
        </>
      )}

      {session.phase === 'answering' && q && (
        <QuestionCard
          question={q}
          index={session.currentQ}
          total={activePaper.questions.length}
          value={value}
          onChange={(v) => session.setAnswer(q.id, v)}
          showFeedback={feedbackMode}
          isCorrect={isAnswerCorrect(value, q.answer)}
          onNext={onQuestionNext}
        />
      )}

      {session.phase === 'explain' && (
        <div className="card stack">
          <h2 className="serif" style={{ fontSize: 24, fontWeight: 900 }}>
            什么是{method.title}？
          </h2>
          {method.id === 'palace' && <PalaceExplainer />}
          <ol className="v2-numlist">
            {method.explain.map((p, i) => (
              <li key={p.slice(0, 12)}>
                <span className="n" aria-hidden="true">{i + 1}</span>
                <span>{p}</span>
              </li>
            ))}
          </ol>
          {method.example && <p className="muted">{method.example}</p>}
          {blindSummary && (
            <p>
              你盲听正确 {blindSummary.correct}/{blindSummary.total} 题
              {session.blindScoreHint !== null ? `（约 ${session.blindScoreHint} 分）` : ''}。
            </p>
          )}
          {isChunking ? (
            <GroupingHintPanel chunks={blindPaper.chunks} visible mode="full" />
          ) : method.id === 'palace' ? null : (
            <MethodHintPanel
              title={`${method.title} · 挂钩维度`}
              cues={method.replayCues}
              visible
              mode="full"
              helper="下一步会换一篇同难度新材料，播放时只显示维度标签来检验真实迁移效果。"
            />
          )}
          <button type="button" className="btn-gradient btn-cta press" onClick={session.goReplayReady}>
            下一步：用方法听新材料
            <Chevron />
          </button>
        </div>
      )}

      {(session.phase === 'replay_ready' || session.phase === 'replaying') && (
        <>
          <div className="card">
            <div className="muted" style={{ marginBottom: 4 }} data-testid="teach-replay-paper">
              同难度新材料：{replayPaper.title}
            </div>
            <p style={{ fontWeight: 600 }}>第三步：带着方法听新材料</p>
            <p className="muted" style={{ marginTop: 6 }}>
              我们换了一篇同难度新材料来检验方法迁移。播放时对照下方提示挂钩记忆；答题时提示会收起。
            </p>
          </div>
          {isChunking ? (
            <GroupingHintPanel chunks={replayPaper.chunks} visible mode="tagsOnly" />
          ) : method.id === 'palace' ? (
            <PalaceRouteCard
              pegs={palacePegs}
              scenes={confirmedScenes}
              placements={scenePlacements}
              selectedId={selectedSceneId}
              onSelect={setSelectedSceneId}
              onPlace={placeScene}
              mode={session.phase === 'replaying' ? 'recall' : 'place'}
              revealed={false}
            />
          ) : (
            <MethodHintPanel
              title={`${method.title}提示`}
              cues={method.replayCues}
              visible
              mode="tagsOnly"
              helper="只看维度，自己把听到的新材料内容挂钩上去"
            />
          )}
          {session.audioFailed || session.readingFallback ? (
            <PlayCard
              playStatus={session.playStatus}
              progress={session.playProgress}
              phase={session.phase}
              playedOnce={false}
              onPlay={() => {
                setAnsweringPass('after');
                session.startReplay();
              }}
              audioFailed={session.audioFailed}
              onRetryAudio={session.retryPlay}
              onStartReading={session.startTimedReading}
              readingFallback={session.readingFallback}
              readingPassage={replayPaper.passage}
              readingRemainingSec={session.readingRemainingSec}
              readingTotalSec={session.readingTotalSec}
              onFinishReading={session.finishTimedReading}
              img1x={hero1x}
              img2x={hero2x}
            />
          ) : (
            <PlayOnceBar
              playStatus={session.playStatus}
              phase={session.phase}
              playedOnce={false}
              allowReplay
              label="播放新材料（带方法提示）"
              onPlay={() => {
                setAnsweringPass('after');
                session.startReplay();
              }}
              hint="已切换同难度新材料，检验方法迁移"
            />
          )}
        </>
      )}

      {session.phase === 'compare' && (
        <>
          <section className="card stack" aria-labelledby="cmp-h">
            <h2 id="cmp-h" className="serif" style={{ fontSize: 24, fontWeight: 900 }}>对比结果</h2>
            <p className="muted">用了「{method.title}」前后，答对的题数对比。</p>
            <p className="teach-parallel-note" data-testid="teach-parallel-note">
              已用同难度新材料检验迁移效果（盲听：{blindPaper.title} → 用方法后：{replayPaper.title}）
            </p>
            <CompareColumns blind={blindSummary} after={afterSummary} />
          </section>
          {method.id === 'palace' && (
            <section className="card stack" aria-labelledby="route-h" data-testid="route-recall">
              <h2 id="route-h" className="serif" style={{ fontSize: 22, fontWeight: 900 }}>路线回忆</h2>
              <p className="muted">把要记的内容依次放在你定制的熟悉路线上：</p>
              <ol className="route-dots">
                {palacePegs.map((peg, i) => {
                  const url = imageUrlForPeg(scenePlacements, peg.id, confirmedScenes);
                  return (
                    <li key={peg.id} data-testid="route-stop">
                      <span className="n">{i + 1}</span>
                      {peg.slip}
                      {url && <img className="placed" src={url} alt={`${peg.slip}放的画面`} width={40} height={40} />}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          <Link to="/methods" className="btn-gradient btn-cta press">
            返回方法列表
            <Chevron />
          </Link>
          <Link to="/" className="btn-soft press">
            返回首页
          </Link>
        </>
      )}
    </Layout>
  );
}
