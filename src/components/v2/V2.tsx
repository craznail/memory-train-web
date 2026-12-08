import type { PlayStatus } from '../../lib/audio';
import {
  PLAYBACK_RATES,
  PLAYBACK_RATE_SHORT,
  type PlaybackRate,
} from '../../lib/playbackPrefs';
import type { Question } from '../../types';

export function Chevron() {
  return (
    <svg className="chev" width="9" height="15" viewBox="0 0 7 12" aria-hidden="true">
      <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ProgressBar({ index, total }: { index: number; total: number }) {
  const pct = total ? Math.round(((index + 1) / total) * 100) : 0;
  return (
    <div className="v2-progress">
      <div className="v2-progress-track" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1} aria-label={`第 ${index + 1}/${total} 题`}>
        <div className="v2-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="v2-progress-label" aria-hidden="true">
        第 <strong>{index + 1}</strong>/{total} 题
      </span>
    </div>
  );
}

const WAVE = [10, 18, 26, 14, 30, 22, 12, 28, 16, 24, 10, 20, 14];
interface PlayCardProps {
  phase: string;
  playedOnce: boolean;
  playStatus?: PlayStatus;
  /** Current playback progress ratio (0..1) while playing. */
  progress?: number;
  /** Optional playback speed control (used in practice/daily/wrongbook, omitted in formal test). */
  playbackRate?: PlaybackRate;
  onPlaybackRateChange?: (rate: PlaybackRate) => void;
  onPlay: () => void;
  img1x: string;
  img2x: string;
  note?: string;
  /** Practice: no 仅播放一次 pill; after playback shows a 再听一遍 button */
  onReplay?: () => void;
  replaying?: boolean;
  /** REQ-06: interactive fallback when audio/TTS fails or stalls */
  audioFailed?: boolean;
  onRetryAudio?: () => void;
  onStartReading?: () => void;
  readingFallback?: boolean;
  readingPassage?: string;
  readingRemainingSec?: number;
  readingTotalSec?: number;
  onFinishReading?: () => void;
}
/** v2 single-play card: 仅播放一次 → 播放中（声波） → 已播放（disabled）. */
const ReplayIcon = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6V3L7 8l5 5V9c2.76 0 5 2.24 5 5a5 5 0 1 1-8.66-3.46l-1.51-1.51A7 7 0 1 0 12 6z" fill="#fff" />
  </svg>
);

const PlayingWaveIcon = () => (
  <svg className="v2-play-wave-icon" data-testid="play-wave-icon" width="28" height="24" viewBox="0 0 28 24" aria-hidden="true">
    <rect className="b1" x="2" y="7" width="3.5" height="10" rx="1.75" fill="#fff" />
    <rect className="b2" x="8.5" y="3" width="3.5" height="18" rx="1.75" fill="#fff" />
    <rect className="b3" x="15" y="6" width="3.5" height="12" rx="1.75" fill="#fff" />
    <rect className="b4" x="21.5" y="4" width="3.5" height="16" rx="1.75" fill="#fff" />
  </svg>
);

export function PlayCard({
  phase,
  playedOnce,
  playStatus = 'idle',
  progress = 0,
  playbackRate,
  onPlaybackRateChange,
  onPlay,
  img1x,
  img2x,
  note,
  onReplay,
  replaying = false,
  audioFailed = false,
  onRetryAudio,
  onStartReading,
  readingFallback = false,
  readingPassage,
  readingRemainingSec = 0,
  readingTotalSec = 0,
  onFinishReading,
}: PlayCardProps) {
  if (readingFallback && readingPassage) {
    const readPct = readingTotalSec > 0
      ? Math.round((Math.max(0, readingRemainingSec) / readingTotalSec) * 100)
      : 0;
    return (
      <div className="card timed-reading-card enter" data-testid="timed-reading-card" role="region" aria-label="限时默读材料">
        <div className="timed-reading-hd">
          <span className="v2-pill">文字兜底 · 限时默读</span>
          <span
            className={`intf-timer-pill${readingRemainingSec <= 3 ? ' is-urgent' : ''}`}
            role="status"
            data-testid="reading-timer"
          >
            剩余 {readingRemainingSec}s
          </span>
        </div>
        <div className="intf-timer-bar" aria-hidden="true">
          <div className="intf-timer-fill" style={{ width: `${readPct}%` }} />
        </div>
        <p className="timed-reading-text">{readingPassage}</p>
        <p className="muted" style={{ fontSize: 12.5 }}>
          倒计时结束后原文自动收起并进入下一步，请专注记住关键信息。
        </p>
        {onFinishReading && (
          <button type="button" className="btn-gradient btn-cta press" onClick={onFinishReading}>
            我读完了，继续
            <Chevron />
          </button>
        )}
      </div>
    );
  }

  const canReplay = !!onReplay;
  const playing = (phase === 'playing' || replaying) && !audioFailed;
  const played = playedOnce && !playing && !audioFailed;
  // data-state stays "played" when replay is available so existing callers keep working;
  // the button itself uses data-kind="replay" and stays orange.
  const state = audioFailed ? 'error' : playing ? 'playing' : played ? 'played' : 'ready';
  const replayReady = played && canReplay;
  const label = audioFailed
    ? '语音播报受阻'
    : playing
      ? (playStatus === 'loading' ? '加载中…' : '正在播报，请专注聆听…')
      : replayReady
        ? '再听一遍'
        : played
          ? '已播放'
          : '播放听力材料';
  const progressPct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div className="card v2-play-card" data-testid="play-card" data-state={state}>
      <img className="bg" src={img1x} srcSet={`${img1x} 1x, ${img2x} 2x`} alt="" aria-hidden="true" />
      <div className="inner">
        {!played && !canReplay && !audioFailed && (
        <span className="v2-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="var(--color-primary)" /></svg>
          仅播放一次
        </span>
        )}
        {audioFailed ? (
          <div className="audio-fallback" data-testid="audio-fallback-panel" role="alert">
            <div className="audio-fallback-title">当前设备语音播报未成功</div>
            <p className="audio-fallback-desc">
              可能是浏览器静音限制或系统语音暂不可用，可重试朗读或改用限时默读继续训练。
            </p>
            <div className="btn-pair audio-fallback-actions">
              {onRetryAudio && (
                <button type="button" className="btn-primary press" onClick={onRetryAudio} data-testid="retry-audio-btn">
                  重试朗读
                </button>
              )}
              {onStartReading && (
                <button type="button" className="btn-secondary press" onClick={onStartReading} data-testid="timed-reading-btn">
                  改用限时默读
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="v2-play-row">
              <button
                type="button"
                className="v2-play-btn press"
                data-state={state}
                data-kind={replayReady ? 'replay' : undefined}
                disabled={playing || (played && !canReplay)}
                onClick={replayReady ? onReplay : onPlay}
                aria-label={label}
              >
                {replayReady ? (
                  <ReplayIcon />
                ) : played ? (
                  <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="#fff" opacity="0.9" /></svg>
                ) : playing ? (
                  <PlayingWaveIcon />
                ) : (
                  <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="#fff" /></svg>
                )}
              </button>
              {replayReady ? null : state === 'ready' ? (
                <div className="v2-wave" aria-hidden="true">{WAVE.map((h, i) => <i key={i} style={{ height: h }} />)}</div>
              ) : (
                <span className="v2-play-state" role="status">{playStatus === 'loading' ? '加载中…' : '播报中…'}</span>
              )}
            </div>
            {playing && (
              <div
                className="v2-play-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
                aria-label="播放进度"
                data-testid="play-progress"
              >
                <div className="v2-play-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            )}
            {playing && playStatus === 'error' ? (
              <p className="v2-play-note" role="status">预录加载失败，已切换系统语音兜底</p>
            ) : playing && playStatus === 'tts_unavailable' ? (
              <p className="v2-play-note" role="status">系统语音暂不可用</p>
            ) : (
              <p className="v2-play-note">{played ? (canReplay ? '没听清可以再听一遍' : '材料已播放，不可重听') : note ?? (canReplay ? '请集中注意力听材料' : '请集中注意力，材料只播放一次')}</p>
            )}
            {onPlaybackRateChange && playbackRate && (
              <div className="v2-speed-row" role="radiogroup" aria-label="朗读语速" data-testid="speed-control">
                <span className="v2-speed-label">语速</span>
                {PLAYBACK_RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={playbackRate === r}
                    className={playbackRate === r ? 'v2-speed-chip is-active' : 'v2-speed-chip'}
                    disabled={playing}
                    onClick={() => onPlaybackRateChange(r)}
                  >
                    {PLAYBACK_RATE_SHORT[r]}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** v2 four-choice list. Selected = orange border + light orange bg; never shows right/wrong. */
export function ChoiceList({ question, value, onChange }: { question: Question; value: string; onChange: (v: string) => void }) {
  return (
    <div className="stack" style={{ gap: 10 }} role="radiogroup" aria-label={question.prompt}>
      {(question.choices ?? []).map((c, i) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} className={`opt-v2 press${value === c ? ' selected' : ''}`} onClick={() => onChange(c)}>
          <span className="letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
          <span>{c}</span>
        </button>
      ))}
    </div>
  );
}

export function StepDots({ steps, active }: { steps: readonly string[]; active: number }) {
  return (
    <ol className="v2-stepper" aria-label="学习步骤">
      {steps.map((s, i) => (
        <li key={s} className={`v2-step${i === active ? ' active' : ''}${i < active ? ' done' : ''}`} aria-current={i === active ? 'step' : undefined}>
          <span className="num">{i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}
