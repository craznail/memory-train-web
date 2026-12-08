import { speak, stopSpeaking } from './tts';

export type PlayStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'ended'
  | 'error'
  | 'tts_unavailable';

let currentAudio: HTMLAudioElement | null = null;
let progressTimer: ReturnType<typeof setInterval> | null = null;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let loadTimer: ReturnType<typeof setTimeout> | null = null;
let activeSessionId = 0;

function clearTimers(): void {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  if (watchdogTimer) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
  if (loadTimer) {
    clearTimeout(loadTimer);
    loadTimer = null;
  }
}

/** Recommended timed silent-reading duration (seconds) when audio/TTS is unavailable. */
export function readingDurationSec(text: string): number {
  const chars = text.replace(/\s/g, '').length;
  return Math.max(8, Math.ceil(chars / 4.5));
}

export function stopPlayback(): void {
  activeSessionId += 1;
  clearTimers();
  if (currentAudio) {
    const audio = currentAudio;
    currentAudio = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  stopSpeaking();
}

function startFakeProgress(
  sessionId: number,
  durationMs: number,
  onProgress?: (ratio: number) => void,
): void {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  const start = Date.now();
  progressTimer = setInterval(() => {
    if (sessionId !== activeSessionId) {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      return;
    }
    const ratio = Math.min(0.98, (Date.now() - start) / durationMs);
    onProgress?.(ratio);
    if (ratio >= 0.98 && progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
  }, 200);
}

/**
 * Prefer pre-recorded audioUrl; on missing/error/load-timeout fall back to Web Speech TTS.
 * Includes a playback watchdog so stalled TTS/audio triggers fallback instead of hanging forever.
 */
export function playPassage(opts: {
  text: string;
  audioUrl?: string;
  estimatedDurationMs?: number;
  playbackRate?: number;
  /** Override safety watchdog timeout (ms) for tests. */
  watchdogMs?: number;
  /** Override MP3 load timeout (ms) before falling back to TTS. */
  audioLoadTimeoutMs?: number;
  /** Override async voice-list wait (ms) for TTS. */
  voiceWaitMs?: number;
  onStatus?: (s: PlayStatus) => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
  /** Called when playback fails or times out so UI can offer Retry / Timed Reading fallback. */
  onFallbackRequired?: (reason: string) => void;
}): void {
  const {
    text,
    audioUrl,
    estimatedDurationMs,
    playbackRate,
    watchdogMs,
    audioLoadTimeoutMs = 8000,
    voiceWaitMs,
    onStatus,
    onProgress,
    onEnd,
    onFallbackRequired,
  } = opts;

  const rate =
    typeof playbackRate === 'number' && Number.isFinite(playbackRate)
      ? Math.min(2, Math.max(0.5, playbackRate))
      : 1;
  stopPlayback();
  const sessionId = ++activeSessionId;
  const isActive = () => sessionId === activeSessionId;

  const baseDur = estimatedDurationMs ?? Math.max(12000, text.length * 260);
  const scaledDur = Math.max(2000, Math.round(baseDur / rate));
  const effectiveWatchdogMs =
    typeof watchdogMs === 'number' && watchdogMs > 0
      ? watchdogMs
      : Math.max(Math.round(scaledDur * 1.8), 15000);

  let finished = false;
  const finish = () => {
    if (finished || !isActive()) return;
    finished = true;
    clearTimers();
    currentAudio = null;
    onProgress?.(1);
    onStatus?.('ended');
    onEnd?.();
  };

  const failToFallback = (reason: string) => {
    if (finished || !isActive()) return;
    finished = true;
    clearTimers();
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    stopSpeaking();
    onStatus?.('tts_unavailable');
    if (onFallbackRequired) {
      onFallbackRequired(reason);
    } else {
      onEnd?.();
    }
  };

  const armWatchdog = () => {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    watchdogTimer = setTimeout(() => {
      if (!isActive() || finished) return;
      console.warn('[audio] playback watchdog timeout');
      failToFallback('timeout');
    }, effectiveWatchdogMs);
  };

  const runTts = (statusBeforeSpeak: 'playing' | 'error') => {
    if (!isActive() || finished) return;
    onStatus?.(statusBeforeSpeak);
    startFakeProgress(sessionId, scaledDur, onProgress);
    armWatchdog();
    speak(text, {
      rate,
      voiceWaitMs,
      autoAdvanceOnError: !onFallbackRequired,
      onEnd: finish,
      onError: (reason) => {
        if (!isActive() || finished) return;
        clearTimers();
        if (onFallbackRequired) {
          finished = true;
          onStatus?.('tts_unavailable');
          onFallbackRequired(reason || 'tts_error');
        } else {
          onStatus?.('tts_unavailable');
        }
      },
    });
  };

  const fallbackTts = (reason?: string) => {
    if (!isActive() || finished) return;
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = null;
    }
    if (reason) console.warn('[audio] fallback TTS:', reason);
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    runTts('error');
  };

  if (!audioUrl) {
    runTts('playing');
    return;
  }

  onStatus?.('loading');
  const audio = new Audio(audioUrl);
  audio.preload = 'auto';
  audio.playbackRate = rate;
  currentAudio = audio;

  let canPlayFired = false;
  if (audioLoadTimeoutMs > 0) {
    loadTimer = setTimeout(() => {
      if (!isActive() || finished || canPlayFired) return;
      fallbackTts(`load timeout for ${audioUrl}`);
    }, audioLoadTimeoutMs);
  }

  const onCanPlay = () => {
    if (!isActive() || finished) return;
    canPlayFired = true;
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = null;
    }
    audio.playbackRate = rate;
    onStatus?.('playing');
    armWatchdog();
    audio.play().catch((err) => {
      fallbackTts(String(err));
    });
  };

  let lastTime = -1;
  const onTime = () => {
    if (!isActive() || finished) return;
    if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
      onProgress?.(audio.currentTime / audio.duration);
    }
    if (audio.currentTime > lastTime) {
      lastTime = audio.currentTime;
      armWatchdog();
    }
  };

  audio.addEventListener('canplaythrough', onCanPlay, { once: true });
  audio.addEventListener('timeupdate', onTime);
  audio.addEventListener('ended', finish, { once: true });
  audio.addEventListener(
    'error',
    () => {
      fallbackTts(`failed to load ${audioUrl}`);
    },
    { once: true },
  );

  audio.load();
}
