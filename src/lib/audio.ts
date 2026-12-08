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
let activeSessionId = 0;

function clearProgressTimer(): void {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
}

export function stopPlayback(): void {
  activeSessionId += 1;
  clearProgressTimer();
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
  clearProgressTimer();
  const start = Date.now();
  progressTimer = setInterval(() => {
    if (sessionId !== activeSessionId) {
      clearProgressTimer();
      return;
    }
    const ratio = Math.min(1, (Date.now() - start) / durationMs);
    onProgress?.(ratio);
    if (ratio >= 1) clearProgressTimer();
  }, 200);
}

/**
 * Prefer pre-recorded audioUrl; on missing/error fall back to Web Speech TTS.
 */
export function playPassage(opts: {
  text: string;
  audioUrl?: string;
  estimatedDurationMs?: number;
  playbackRate?: number;
  onStatus?: (s: PlayStatus) => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
}): void {
  const { text, audioUrl, estimatedDurationMs, playbackRate, onStatus, onProgress, onEnd } = opts;
  const rate =
    typeof playbackRate === 'number' && Number.isFinite(playbackRate)
      ? Math.min(2, Math.max(0.5, playbackRate))
      : 1;
  stopPlayback();
  const sessionId = ++activeSessionId;
  const isActive = () => sessionId === activeSessionId;

  let finished = false;
  const finish = () => {
    if (finished || !isActive()) return;
    finished = true;
    clearProgressTimer();
    currentAudio = null;
    onProgress?.(1);
    onStatus?.('ended');
    onEnd?.();
  };

  const runTts = (statusBeforeSpeak: 'playing' | 'error') => {
    if (!isActive()) return;
    onStatus?.(statusBeforeSpeak);
    const baseDur = estimatedDurationMs ?? Math.max(12000, text.length * 260);
    const dur = Math.max(2000, Math.round(baseDur / rate));
    startFakeProgress(sessionId, dur, onProgress);
    speak(text, {
      rate,
      onEnd: finish,
      onError: () => {
        if (!isActive()) return;
        clearProgressTimer();
        onStatus?.('tts_unavailable');
      },
    });
  };

  const fallbackTts = (reason?: string) => {
    if (!isActive()) return;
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

  const onCanPlay = () => {
    if (!isActive()) return;
    audio.playbackRate = rate;
    onStatus?.('playing');
    audio.play().catch((err) => {
      fallbackTts(String(err));
    });
  };

  const onTime = () => {
    if (!isActive()) return;
    if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
      onProgress?.(audio.currentTime / audio.duration);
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
