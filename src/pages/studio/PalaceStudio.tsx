import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudioShell } from '../../components/StudioShell';
import { PegPicture } from '../../components/PegPicture';
import { SceneTray } from '../../components/SceneTray';
import { useDisplayScenes } from '../../hooks/useDisplayScenes';
import { papersForAudience } from '../../data/papers';
import {
  MAX_PER_SITE,
  PALACE_POINTS,
  palacePointsFromPaper,
  palacePointsFromWrongBook,
  type PalacePoint,
  type PalaceSite,
} from '../../data/palaceStudio';
import { loadAudiencePack } from '../../lib/audiencePrefs';
import {
  isCustomPalaceRoute,
  loadPalaceRoute,
  resetPalaceRoute,
  savePalaceRoute,
} from '../../lib/palaceRoute';
import {
  imageUrlForPeg,
  loadConfirmedScenes,
  placeConfirmedImage,
  sceneIdFromDrop,
  type ConfirmedScene,
} from '../../lib/confirmedScenes';
import { recordStudioDone } from '../../lib/records';
import { loadResolvedWrongBook } from '../../lib/wrongBook';

type Phase = 'route' | 'place' | 'walk' | 'done';
type PointSource = 'default' | 'paper' | 'wrongbook';

type Placements = Record<string, string[]>; // siteId -> pointIds

export function PalaceStudio() {
  const [phase, setPhase] = useState<Phase>('route');
  const [sites, setSites] = useState<PalaceSite[]>(() => loadPalaceRoute());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pointSource, setPointSource] = useState<PointSource>('default');
  const [paperOffset, setPaperOffset] = useState(0);
  const [placements, setPlacements] = useState<Placements>({});
  const [selectedPoint, setSelectedPoint] = useState<string | null>(null);
  const [walkIdx, setWalkIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [guesses, setGuesses] = useState<Record<string, string[]>>({});
  const [walkScores, setWalkScores] = useState<boolean[]>([]);
  const [storedScenes] = useState<ConfirmedScene[]>(() => loadConfirmedScenes());
  // Local IndexedDB copies; 临时图 fall back to the sentence illustration if they expire.
  const scenes = useDisplayScenes(storedScenes);
  const sceneFallback = (pegId: string) =>
    scenes.find((sc) => sc.id === imagePlacements[pegId])?.fallbackUrl ?? null;
  const [imagePlacements, setImagePlacements] = useState<Record<string, string>>({});
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);

  const audiencePapers = useMemo(() => papersForAudience(loadAudiencePack()), []);
  const wrongBookPoints = useMemo(
    () => palacePointsFromWrongBook(loadResolvedWrongBook()),
    [],
  );

  const activePaper = audiencePapers[paperOffset % audiencePapers.length];
  const activePoints = useMemo<PalacePoint[]>(() => {
    if (pointSource === 'paper' && activePaper) {
      return palacePointsFromPaper(activePaper);
    }
    if (pointSource === 'wrongbook' && wrongBookPoints.length > 0) {
      return wrongBookPoints;
    }
    return PALACE_POINTS;
  }, [pointSource, activePaper, wrongBookPoints]);

  const allowedSceneIds = scenes.map((s) => s.id);

  const switchPointSource = (next: PointSource) => {
    if (next === 'wrongbook' && wrongBookPoints.length === 0) return;
    if (next === 'paper' && pointSource === 'paper') {
      setPaperOffset((n) => (n + 1) % audiencePapers.length);
    }
    setPointSource(next);
    setPlacements({});
    setSelectedPoint(null);
  };

  const placeScene = (pegId: string, sceneId: string) => {
    setImagePlacements((prev) => placeConfirmedImage(prev, pegId, sceneId, allowedSceneIds));
    setSelectedSceneId(null);
  };

  const placedIds = useMemo(
    () => new Set(Object.values(placements).flat()),
    [placements],
  );
  const pool = activePoints.filter((p) => !placedIds.has(p.id));
  const placedCount = placedIds.size;

  const renameSite = (id: string, name: string) => {
    setSites((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, name } : s));
      if (name.trim()) savePalaceRoute(next);
      return next;
    });
  };

  const commitSiteEdit = () => {
    setEditingId(null);
    savePalaceRoute(sites);
    setSites(loadPalaceRoute());
  };

  const onResetRoute = () => {
    setEditingId(null);
    setSites(resetPalaceRoute());
  };

  const placeOnSite = (siteId: string) => {
    if (!selectedPoint) return;
    const cur = placements[siteId] ?? [];
    if (cur.length >= MAX_PER_SITE) return;
    if (cur.includes(selectedPoint)) return;
    setPlacements({ ...placements, [siteId]: [...cur, selectedPoint] });
    setSelectedPoint(null);
  };

  const removeFromSite = (siteId: string, pointId: string) => {
    const cur = (placements[siteId] ?? []).filter((id) => id !== pointId);
    const next = { ...placements };
    if (cur.length) next[siteId] = cur;
    else delete next[siteId];
    setPlacements(next);
  };

  const pointsFor = (siteId: string): PalacePoint[] =>
    (placements[siteId] ?? [])
      .map((id) => activePoints.find((p) => p.id === id))
      .filter(Boolean) as PalacePoint[];

  const startWalk = () => {
    setWalkIdx(0);
    setRevealed(false);
    setGuesses({});
    setWalkScores([]);
    setPhase('walk');
  };

  const toggleGuess = (siteId: string, pointId: string) => {
    if (revealed) return;
    const cur = guesses[siteId] ?? [];
    const next = cur.includes(pointId)
      ? cur.filter((id) => id !== pointId)
      : [...cur, pointId];
    setGuesses({ ...guesses, [siteId]: next });
  };

  const revealAndScore = () => {
    const site = sites[walkIdx];
    const truth = new Set(placements[site.id] ?? []);
    const guess = new Set(guesses[site.id] ?? []);
    const ok =
      truth.size === guess.size && [...truth].every((id) => guess.has(id));
    setWalkScores((s) => [...s, ok]);
    setRevealed(true);
  };

  const nextStation = () => {
    if (walkIdx >= sites.length - 1) {
      recordStudioDone();
      setPhase('done');
      return;
    }
    setWalkIdx((i) => i + 1);
    setRevealed(false);
  };

  const correctCount = walkScores.filter(Boolean).length;
  const rate = walkScores.length
    ? Math.round((correctCount / walkScores.length) * 100)
    : 0;

  const resetAll = () => {
    setPhase('route');
    setSites(loadPalaceRoute());
    setPlacements({});
    setSelectedPoint(null);
    setWalkIdx(0);
    setRevealed(false);
    setGuesses({});
    setWalkScores([]);
    setImagePlacements({});
    setSelectedSceneId(null);
  };

  if (phase === 'route') {
    const customized = isCustomPalaceRoute(sites);
    return (
      <StudioShell title="宫殿工作台" step={1} total={4}>
        <div className="card stack">
          <div style={{ fontWeight: 700 }}>选一条熟悉路线 · 家</div>
          <p className="muted">点位点可改名，路线会自动保存并在「记忆宫殿」教学中同步使用</p>
          {sites.map((s) => (
            <div key={s.id} className="row" style={{ gap: 8 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 99,
                  background: 'var(--color-primary-soft)',
                  color: 'var(--color-primary-text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                ·
              </div>
              {editingId === s.id ? (
                <input
                  autoFocus
                  value={s.name}
                  onChange={(e) => renameSite(s.id, e.target.value)}
                  onBlur={commitSiteEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitSiteEdit();
                  }}
                  className="studio-input"
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 12,
                    fontSize: 16,
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="btn-secondary editable-item"
                  style={{ flex: 1, textAlign: 'left' }}
                  onClick={() => setEditingId(s.id)}
                >
                  {s.name} · 改名
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              savePalaceRoute(sites);
              setPhase('place');
            }}
          >
            确认路线，开始放置
          </button>
          {customized && (
            <button
              type="button"
              className="backup-reset-link"
              data-testid="palace-reset-route"
              onClick={onResetRoute}
            >
              恢复默认路线
            </button>
          )}
        </div>
      </StudioShell>
    );
  }

  if (phase === 'place') {
    return (
      <StudioShell title="宫殿工作台" step={2} total={4}>
        <div className="card stack">
          <div style={{ fontWeight: 700 }}>把要点放到位点</div>
          <div className="studio-source-bar" data-testid="palace-source-switch">
            <button
              type="button"
              className={`paper-chip${pointSource === 'default' ? ' is-active' : ''}`}
              onClick={() => switchPointSource('default')}
            >
              默认示例
            </button>
            <button
              type="button"
              className={`paper-chip${pointSource === 'paper' ? ' is-active' : ''}`}
              onClick={() => switchPointSource('paper')}
              data-testid="palace-source-paper"
            >
              {pointSource === 'paper' ? '换一套听力卷' : '随机听力卷要点'}
            </button>
            <button
              type="button"
              className={`paper-chip${pointSource === 'wrongbook' ? ' is-active' : ''}`}
              disabled={wrongBookPoints.length === 0}
              onClick={() => switchPointSource('wrongbook')}
              data-testid="palace-source-wrongbook"
            >
              {wrongBookPoints.length > 0
                ? `我的错题本（${wrongBookPoints.length}）`
                : '我的错题本（空）'}
            </button>
          </div>
          <p className="muted">
            {pointSource === 'paper' && activePaper
              ? `当前要点来自：${activePaper.title} · `
              : pointSource === 'wrongbook'
                ? '当前要点来自：我的错题本 · '
                : ''}
            先点要点，再点位点（每点最多 {MAX_PER_SITE} 个）· 已放 {placedCount}/
            {activePoints.length}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sites.map((s) => {
              const pts = pointsFor(s.id);
              const full = pts.length >= MAX_PER_SITE;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (selectedSceneId) {
                      placeScene(s.id, selectedSceneId);
                      return;
                    }
                    placeOnSite(s.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const id = sceneIdFromDrop(e.dataTransfer, allowedSceneIds);
                    if (id) placeScene(s.id, id);
                  }}
                  className="card"
                  style={{
                    textAlign: 'left',
                    border:
                      selectedSceneId || (selectedPoint && !full)
                        ? '2px solid var(--color-primary)'
                        : '1.5px solid var(--color-border-input)',
                    cursor: selectedSceneId || (selectedPoint && !full) ? 'pointer' : 'default',
                  }}
                >
                  <div className="row" style={{ gap: 10, marginBottom: 6 }}>
                    <PegPicture
                      phase="place"
                      revealed={false}
                      imageUrl={imageUrlForPeg(imagePlacements, s.id, scenes)}
                      fallbackUrl={sceneFallback(s.id)}
                      text=""
                    />
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 99,
                        background: 'var(--color-primary)',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      {pts.length}
                    </span>
                    <strong>{s.name}</strong>
                    {full && <span className="muted">已满</span>}
                  </div>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    {pts.length === 0 && <span className="muted">空位点</span>}
                    {pts.map((p) => (
                      <span
                        key={p.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromSite(s.id, p.id);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: 'var(--color-primary-soft)',
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        {p.label}·{p.text} ×
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <SceneTray
          scenes={scenes}
          selectedId={selectedSceneId}
          onSelect={setSelectedSceneId}
        />

        <div className="card stack">
          <div style={{ fontWeight: 700 }}>待放要点池</div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {pool.length === 0 && <span className="muted">要点已全部放下</span>}
            {pool.map((p) => (
              <button
                key={p.id}
                type="button"
                className={selectedPoint === p.id ? 'btn-primary' : 'btn-secondary'}
                style={{ fontSize: 14 }}
                onClick={() =>
                  setSelectedPoint((cur) => (cur === p.id ? null : p.id))
                }
              >
                {p.label} · {p.text}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="btn-primary"
          disabled={placedCount === 0}
          onClick={startWalk}
        >
          开始走一圈
        </button>
      </StudioShell>
    );
  }

  if (phase === 'walk') {
    const site = sites[walkIdx];
    const truth = pointsFor(site.id);
    const truthIds = new Set(truth.map((p) => p.id));
    const guess = guesses[site.id] ?? [];

    return (
      <StudioShell title="宫殿工作台" step={3} total={4}>
        <div className="muted" style={{ marginBottom: 8 }}>
          第 {walkIdx + 1}/{sites.length} 站
        </div>
        <div className="card stack" style={{ textAlign: 'center' }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 99,
              margin: '0 auto',
              background: 'var(--color-primary-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 28,
            }}
          >
            📍
          </div>
          <div className="page-title" style={{ fontSize: 22 }}>
            {site.name}
          </div>
          <PegPicture
            phase="recall"
            revealed={revealed}
            imageUrl={imageUrlForPeg(imagePlacements, site.id, scenes)}
            fallbackUrl={sceneFallback(site.id)}
            text={
              truth.length
                ? truth.map((p) => `${p.label}·${p.text}`).join('、')
                : (scenes.find((sc) => sc.id === imagePlacements[site.id])?.sentence ?? '')
            }
          />
          {!revealed ? (
            <>
              <p style={{ fontWeight: 700 }}>这里放了什么？</p>
              <p className="muted">多选你记得挂在这里的要点</p>
              <div className="stack" style={{ gap: 8 }}>
                {activePoints.map((p) => {
                  const on = guess.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={on ? 'btn-primary' : 'btn-secondary'}
                      onClick={() => toggleGuess(site.id, p.id)}
                    >
                      {p.label} · {p.text}
                    </button>
                  );
                })}
              </div>
              <button type="button" className="btn-primary" onClick={revealAndScore}>
                揭晓对照
              </button>
            </>
          ) : (
            <>
              <p
                style={{
                  fontWeight: 800,
                  color: walkScores[walkScores.length - 1]
                    ? 'var(--color-success)'
                    : 'var(--color-error)',
                }}
              >
                {walkScores[walkScores.length - 1] ? '记对了' : '差一点'}
              </p>
              <div style={{ textAlign: 'left' }}>
                <div className="muted" style={{ marginBottom: 4 }}>
                  实际放置
                </div>
                {truth.length === 0 ? (
                  <p>空位点</p>
                ) : (
                  truth.map((p) => (
                    <div key={p.id}>
                      {p.label} · {p.text}
                    </div>
                  ))
                )}
                <div className="muted" style={{ margin: '8px 0 4px' }}>
                  你的回忆
                </div>
                {guess.length === 0 ? (
                  <p>未选</p>
                ) : (
                  guess.map((id) => {
                    const p = activePoints.find((x) => x.id === id);
                    if (!p) return null;
                    const hit = truthIds.has(id);
                    return (
                      <div
                        key={id}
                        style={{
                          color: hit ? 'var(--color-success)' : 'var(--color-error)',
                        }}
                      >
                        {hit ? '✓' : '×'} {p.label} · {p.text}
                      </div>
                    );
                  })
                )}
              </div>
              <button type="button" className="btn-primary" onClick={nextStation}>
                {walkIdx >= sites.length - 1 ? '看完成结果' : '下一站'}
              </button>
            </>
          )}
        </div>
      </StudioShell>
    );
  }

  return (
    <StudioShell title="宫殿工作台" step={4} total={4}>
      <div className="card stack" style={{ textAlign: 'center', padding: 24 }}>
        <div className="studio-done-row">
          <span className="studio-done-pill">宫殿热身完成</span>
          <span className="studio-checkin-badge" data-testid="studio-checkin-badge">
            ✓ 已计入今日打卡
          </span>
        </div>
        <div style={{ fontSize: 36, fontWeight: 800, color: 'var(--color-primary)' }}>
          {rate}%
        </div>
        <p className="muted">
          走一圈正确 {correctCount}/{walkScores.length} 站 · 不计正式分
        </p>
        <button type="button" className="btn-primary" onClick={resetAll}>
          再练一局
        </button>
        <Link to="/methods" className="btn-secondary">
          回方法列表
        </Link>
      </div>
    </StudioShell>
  );
}
