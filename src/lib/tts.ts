/** Web Speech API TTS helper — play once, Chinese voice preferred, waits for async voices */

let currentUtterance: SpeechSynthesisUtterance | null = null;
let activeSpeakId = 0;
let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
let voiceWaitTimer: ReturnType<typeof setTimeout> | null = null;

function clearFallbackTimer(): void {
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

function clearVoiceWaitTimer(): void {
  if (voiceWaitTimer) {
    clearTimeout(voiceWaitTimer);
    voiceWaitTimer = null;
  }
}

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.speechSynthesis) &&
    typeof window.speechSynthesis.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickChineseVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang === 'zh-CN' && /female|Xiaoxiao|Tingting|Yaoyao|Meijia|Sinji/i.test(v.name)) ||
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
    /** When false, errors invoke onError without auto-calling onEnd (caller renders manual fallback UI). */
    autoAdvanceOnError?: boolean;
    /** Max ms to wait for async voiceschanged before speaking when getVoices() is initially empty. */
    voiceWaitMs?: number;
  },
): boolean {
  clearFallbackTimer();
  clearVoiceWaitTimer();
  const speakId = ++activeSpeakId;
  const delayMs = opts?.unavailableDelayMs ?? 1200;
  const autoAdvance = opts?.autoAdvanceOnError ?? true;
  const voiceWaitMs = opts?.voiceWaitMs ?? 600;
  const speedMul =
    typeof opts?.rate === 'number' && Number.isFinite(opts.rate)
      ? Math.min(2, Math.max(0.5, opts.rate))
      : 1;

  const handleFailure = (reason: string) => {
    opts?.onError?.(reason);
    if (!autoAdvance) return;
    fallbackTimer = setTimeout(() => {
      if (speakId !== activeSpeakId) return;
      fallbackTimer = null;
      opts?.onEnd?.();
    }, delayMs);
  };

  if (!isTtsSupported()) {
    console.warn('SpeechSynthesis not supported');
    handleFailure('unsupported');
    return false;
  }

  let settled = false;

  const dispatchSpeak = () => {
    if (settled || speakId !== activeSpeakId) return;
    clearVoiceWaitTimer();
    const synth = window.speechSynthesis;
    synth.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = Number((0.95 * speedMul).toFixed(2));
    u.pitch = 1;
    const voice = pickChineseVoice();
    if (voice) u.voice = voice;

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
      handleFailure(ev?.error || 'error');
    };

    currentUtterance = u;

    try {
      synth.speak(u);
    } catch (err) {
      if (!settled && speakId === activeSpeakId) {
        settled = true;
        currentUtterance = null;
        handleFailure(String(err));
      }
    }
  };

  // Wait briefly for async voice lists (Safari / Android WebView) BEFORE queueing speak()
  // so the Chinese voice actually takes effect on the first utterance.
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0 || voiceWaitMs <= 0) {
    dispatchSpeak();
    return true;
  }

  const synth = window.speechSynthesis;
  let dispatched = false;
  const onceDispatch = () => {
    if (dispatched || speakId !== activeSpeakId) return;
    dispatched = true;
    clearVoiceWaitTimer();
    if (typeof synth.removeEventListener === 'function') {
      synth.removeEventListener('voiceschanged', onceDispatch);
    } else if (synth.onvoiceschanged === onceDispatch) {
      synth.onvoiceschanged = null;
    }
    dispatchSpeak();
  };

  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', onceDispatch);
  } else {
    synth.onvoiceschanged = onceDispatch;
  }

  voiceWaitTimer = setTimeout(onceDispatch, voiceWaitMs);
  return true;
}

export function stopSpeaking(): void {
  activeSpeakId += 1;
  clearFallbackTimer();
  clearVoiceWaitTimer();
  if (typeof window !== 'undefined' && typeof window.speechSynthesis?.cancel === 'function') {
    window.speechSynthesis.cancel();
  }
  currentUtterance = null;
}

export function isSpeaking(): boolean {
  return (
    Boolean(currentUtterance) ||
    (typeof window !== 'undefined' && Boolean(window.speechSynthesis?.speaking))
  );
}
