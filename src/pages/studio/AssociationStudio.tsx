import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudioShell } from '../../components/StudioShell';
import {
  ASSOC_DEMOS,
  assocDemoFromWrongBook,
  prefabImageUrl,
} from '../../data/associationStudio';
import { acceptScene } from '../../lib/confirmedScenes';
import { cacheSceneImage } from '../../lib/sceneImageCache';
import { recordStudioDone } from '../../lib/records';
import { loadResolvedWrongBook } from '../../lib/wrongBook';
import {
  DAILY_LIMIT_HINT,
  SWAP_EXHAUSTED_HINT,
  canGenerateToday,
  canSwap,
  generateAssociationScene,
  hintForReason,
  isConfigured,
  loadImageGenPrefs,
  type FallbackReason,
  type GenerateOutcome,
} from '../../lib/imageGen';

type Phase = 'demo' | 'create' | 'result' | 'compare';

function SkeletonBlock() {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="image-gen-skeleton" aria-hidden />
      <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
        画面生成中…
      </p>
    </div>
  );
}

export function AssociationStudio() {
  const [demoIdx, setDemoIdx] = useState(0);
  const [useWrongBook, setUseWrongBook] = useState(false);
  const wrongBookDemo = useMemo(() => assocDemoFromWrongBook(loadResolvedWrongBook()), []);
  const demo = useWrongBook && wrongBookDemo ? wrongBookDemo : ASSOC_DEMOS[demoIdx % ASSOC_DEMOS.length];

  const [phase, setPhase] = useState<Phase>('demo');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [myUrl, setMyUrl] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const [quotaTick, setQuotaTick] = useState(0);
  const [sceneKind, setSceneKind] = useState<GenerateOutcome['kind'] | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);

  const demoUrl = prefabImageUrl(demo.imageSeed, demo.title);

  void quotaTick; // refresh prefs after generations
  const prefs = loadImageGenPrefs();
  const configured = isConfigured(prefs);
  const dailyOk = canGenerateToday();
  const dailyBlocked = configured && !dailyOk;
  const previewCaption = text.trim().slice(0, 48);
  const limitPreviewUrl = prefabImageUrl(previewCaption || 'preview', previewCaption);

  const switchToNextDemo = () => {
    setUseWrongBook(false);
    setDemoIdx((i) => (i + 1) % ASSOC_DEMOS.length);
  };

  const toggleWrongBookSource = () => {
    if (!wrongBookDemo) return;
    setUseWrongBook((v) => !v);
  };

  const runGenerate = async (nextSwapCount: number) => {
    const sentence = text.trim();
    if (sentence.length < 4) return;

    setLoading(true);
    setHint(null);

    const outcome = await generateAssociationScene({
      sentence,
      seedSuffix: String(nextSwapCount),
    });

    setLoading(false);
    setMyUrl(outcome.url);
    setSceneKind(outcome.kind);
    setSwapCount(nextSwapCount);
    setQuotaTick((n) => n + 1);

    if (outcome.kind === 'fallback') {
      setHint(hintForReason(outcome.reason as FallbackReason));
    } else {
      setHint(null);
    }
    setPhase('result');
  };

  const onGenerate = () => {
    if (dailyBlocked) return;
    void runGenerate(0);
  };

  const onSwap = () => {
    if (!canSwap(swapCount)) return;
    void runGenerate(swapCount + 1);
  };

  const onAccept = () => {
    if (!myUrl || !sceneKind) return;
    // Only the picture the user confirms enters the palace tray.
    // Swapped-away shots are never passed here; fallbacks are ignored inside acceptScene.
    const accepted = acceptScene({
      url: myUrl,
      sentence: text.trim(),
      kind: sceneKind,
      confirmed: true,
    });
    // Keep a shrunk local copy so the palace still has it after the remote link expires.
    if (accepted.scene && !accepted.scene.localCached) void cacheSceneImage(accepted.scene);
    recordStudioDone();
    setCheckedIn(true);
    setPhase('compare');
  };

  const resetToCreate = () => {
    setPhase('create');
    setMyUrl(null);
    setSceneKind(null);
    setHint(null);
    setSwapCount(0);
    setQuotaTick((n) => n + 1);
  };

  const sourceBar = (
    <div className="studio-source-bar" data-testid="assoc-source-bar">
      <button
        type="button"
        className="paper-chip"
        onClick={switchToNextDemo}
        data-testid="assoc-next-demo"
      >
        换一组要点（{(demoIdx % ASSOC_DEMOS.length) + 1}/{ASSOC_DEMOS.length}）
      </button>
      <button
        type="button"
        className={`paper-chip${useWrongBook ? ' is-active' : ''}`}
        disabled={!wrongBookDemo}
        onClick={toggleWrongBookSource}
        data-testid="assoc-import-wrongbook"
      >
        {wrongBookDemo
          ? useWrongBook
            ? '已导入错题要点 ✓'
            : '从我的错题导入'
          : '从错题导入（暂无错题）'}
      </button>
    </div>
  );

  return (
    <StudioShell title="生图联想" step={3} total={3}>
      {phase === 'demo' && (
        <div className="card stack">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 700 }}>示范：{demo.title}</div>
          </div>
          {sourceBar}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {demo.points.map((p) => (
              <span
                key={p}
                style={{
                  padding: '6px 10px',
                  borderRadius: 999,
                  background: 'var(--color-primary-soft)',
                  fontWeight: 600,
                }}
              >
                {p}
              </span>
            ))}
          </div>
          <img
            src={demoUrl}
            alt="示范画面"
            style={{ width: '100%', borderRadius: 16, display: 'block' }}
          />
          <p style={{ fontWeight: 600 }}>{demo.hook}</p>
          <button type="button" className="btn-primary" onClick={() => setPhase('create')}>
            轮到我造
          </button>
        </div>
      )}

      {phase === 'create' && (
        <div className="card stack">
          <div style={{ fontWeight: 700 }}>自造联想 · {demo.title}</div>
          {sourceBar}
          <p className="muted">把下面这组要点串成夸张画面，再生成配图</p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {demo.points.map((p) => (
              <span
                key={p}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'var(--color-primary-soft)',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {p}
              </span>
            ))}
          </div>
          <textarea
            className="assoc-sentence-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="写出你的画面钩子…"
          />
          {loading && <SkeletonBlock />}
          {!loading && dailyBlocked && (
            <img
              src={limitPreviewUrl}
              alt="示意图"
              style={{ width: '100%', borderRadius: 16, display: 'block' }}
            />
          )}
          <div className="stack" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn-primary"
              disabled={loading || dailyBlocked || text.trim().length < 4}
              onClick={onGenerate}
            >
              生成画面
            </button>
            {dailyBlocked && (
              <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
                {DAILY_LIMIT_HINT}
              </p>
            )}
          </div>
          <button type="button" className="btn-secondary" onClick={() => setPhase('demo')}>
            回看示范
          </button>
          <Link to="/settings" className="muted" style={{ textAlign: 'center', fontSize: 13 }}>
            配置生图服务（可选）
          </Link>
        </div>
      )}

      {phase === 'result' && (
        <div className="card stack">
          <div style={{ fontWeight: 700 }}>你的画面</div>
          {loading ? (
            <SkeletonBlock />
          ) : (
            <>
              {myUrl && (
                <img
                  src={myUrl}
                  alt="生成画面"
                  style={{ width: '100%', borderRadius: 16, display: 'block' }}
                />
              )}
              {hint && (
                <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
                  {hint}
                </p>
              )}
            </>
          )}
          <div className="stack" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={loading || !canSwap(swapCount)}
              onClick={onSwap}
            >
              换一张
            </button>
            {!canSwap(swapCount) && (
              <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
                {SWAP_EXHAUSTED_HINT}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={loading || !myUrl}
            onClick={onAccept}
          >
            就用这张
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={loading}
            onClick={resetToCreate}
          >
            改句子
          </button>
        </div>
      )}

      {phase === 'compare' && myUrl && (
        <div className="card stack">
          <div className="studio-done-row">
            <span style={{ fontWeight: 700 }}>对比（不计分）</span>
            {checkedIn && (
              <span className="studio-checkin-badge" data-testid="studio-checkin-badge">
                ✓ 已计入今日打卡
              </span>
            )}
          </div>
          <div>
            <div className="muted" style={{ marginBottom: 4 }}>
              示范图
            </div>
            <img src={demoUrl} alt="示范" style={{ width: '100%', borderRadius: 12 }} />
          </div>
          <div>
            <div className="muted" style={{ marginBottom: 4 }}>
              我的图
            </div>
            <img src={myUrl} alt="我的" style={{ width: '100%', borderRadius: 16 }} />
          </div>
          <p className="muted">你的钩子：{text}</p>
          <Link to="/methods" className="btn-primary">
            完成，回方法列表
          </Link>
          <button type="button" className="btn-secondary" onClick={resetToCreate}>
            再造一版
          </button>
        </div>
      )}
    </StudioShell>
  );
}
