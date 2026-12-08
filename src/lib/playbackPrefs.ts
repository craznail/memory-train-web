export const PLAYBACK_RATE_KEY = 'mt-playback-rate';

export const PLAYBACK_RATES = [0.8, 1, 1.2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export const PLAYBACK_RATE_LABEL: Record<PlaybackRate, string> = {
  0.8: '慢速 0.8x',
  1: '标准 1.0x',
  1.2: '快速 1.2x',
};

export const PLAYBACK_RATE_SHORT: Record<PlaybackRate, string> = {
  0.8: '0.8x',
  1: '1.0x',
  1.2: '1.2x',
};

export function isPlaybackRate(n: number): n is PlaybackRate {
  return n === 0.8 || n === 1 || n === 1.2;
}

export function loadPlaybackRate(): PlaybackRate {
  try {
    const raw = localStorage.getItem(PLAYBACK_RATE_KEY);
    if (!raw) return 1;
    const parsed = Number(raw);
    return isPlaybackRate(parsed) ? parsed : 1;
  } catch {
    return 1;
  }
}

export function savePlaybackRate(rate: PlaybackRate): void {
  try {
    localStorage.setItem(PLAYBACK_RATE_KEY, String(rate));
  } catch {
    // ignore storage errors
  }
}
