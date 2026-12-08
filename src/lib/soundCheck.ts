/**
 * Lightweight pre-test sound check chime synthesized via Web Audio API.
 * Never depends on network assets or Web Speech TTS, and never consumes playback attempts.
 */

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Play a gentle 0.55s two-note chime (C5 → E5). Returns true when audio playback was initiated. */
export async function playSoundCheckTone(): Promise<boolean> {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return false;

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      await ctx.resume();
    }
    const now = ctx.currentTime;
    const notes: [number, number, number][] = [
      [523.25, now, 0.22],       // C5
      [659.25, now + 0.18, 0.34], // E5
    ];

    for (const [freq, start, dur] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }

    const closing = ctx;
    window.setTimeout(() => {
      closing.close().catch(() => {});
    }, 700);
    return true;
  } catch {
    if (ctx) {
      ctx.close().catch(() => {});
    }
    return false;
  }
}
