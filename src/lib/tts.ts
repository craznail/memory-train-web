/** Web Speech API TTS helper — play once, Chinese voice preferred */

let currentUtterance: SpeechSynthesisUtterance | null = null;
let activeSpeakId = 0;
let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

function clearFallbackTimer(): void {
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickChineseVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang === 'zh-CN' && /female|Xiaoxiao|Tingting|Yaoyao/i.test(v.name)) ||
    voices.find((v) => v.lang === 'zh-CN') ||
    voices.find((v) => v.lang.startsWith('zh'));
  return preferred ?? null;
}

export function speak(
  text: string,
  opts?: {
    rate?: number;
    onEnd?: () => void;
    onError?: (reason?: string) => void;
    /** Delay before auto-advancing when TTS is unavailable/fails so the fallback hint stays visible. */
    unavailableDelayMs?: number;
  },
): boolean {
  clearFallbackTimer();
  const speakId = ++activeSpeakId;
  const delayMs = opts?.unavailableDelayMs ?? 1200;
  const speedMul =
    typeof opts?.rate === 'number' && Number.isFinite(opts.rate)
      ? Math.min(2, Math.max(0.5, opts.rate))
      : 1;

  const scheduleFallbackEnd = (reason: string) => {
    opts?.onError?.(reason);
    fallbackTimer = setTimeout(() => {
      if (speakId !== activeSpeakId) return;
      fallbackTimer = null;
      opts?.onEnd?.();
    }, delayMs);
  };

  if (!isTtsSupported()) {
    console.warn('SpeechSynthesis not supported');
    scheduleFallbackEnd('unsupported');
    return false;
  }

  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = Number((0.95 * speedMul).toFixed(2));
  u.pitch = 1;
  const voice = pickChineseVoice();
  if (voice) u.voice = voice;

  let settled = false;

  u.onend = () => {
    if (settled || speakId !== activeSpeakId) return;
    settled = true;
    currentUtterance = null;
    opts?.onEnd?.();
  };
  u.onerror = (ev) => {
    if (settled || speakId !== activeSpeakId) return;
    settled = true;
    currentUtterance = null;
    scheduleFallbackEnd(ev?.error || 'error');
  };

  currentUtterance = u;

  // Some browsers / Android WebViews load voices asynchronously
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      if (speakId !== activeSpeakId) return;
      const v = pickChineseVoice();
      if (v && currentUtterance === u) currentUtterance.voice = v;
      window.speechSynthesis.onvoiceschanged = null;
    };
  }

  try {
    window.speechSynthesis.speak(u);
    return true;
  } catch (err) {
    if (!settled && speakId === activeSpeakId) {
      settled = true;
      currentUtterance = null;
      scheduleFallbackEnd(String(err));
    }
    return false;
  }
}

export function stopSpeaking(): void {
  activeSpeakId += 1;
  clearFallbackTimer();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  currentUtterance = null;
}

export function isSpeaking(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking;
}
