import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  PLAYBACK_RATE_KEY,
  isPlaybackRate,
  loadPlaybackRate,
  savePlaybackRate,
} from './playbackPrefs';
import { playPassage, stopPlayback } from './audio';
import { stopSpeaking } from './tts';

type Listener = (ev?: unknown) => void;

class FakeAudio {
  static instances: FakeAudio[] = [];
  src: string;
  preload = '';
  playbackRate = 1;
  duration = 10;
  currentTime = 0;
  paused = false;
  private listeners = new Map<string, { fn: Listener; once: boolean }[]>();

  constructor(url: string) {
    this.src = url;
    FakeAudio.instances.push(this);
  }
  addEventListener(type: string, fn: Listener, opts?: { once?: boolean }) {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn, once: !!opts?.once });
    this.listeners.set(type, list);
  }
  emit(type: string) {
    const list = this.listeners.get(type) ?? [];
    const remaining: { fn: Listener; once: boolean }[] = [];
    for (const item of list) {
      item.fn();
      if (!item.once) remaining.push(item);
    }
    this.listeners.set(type, remaining);
  }
  load() {}
  pause() {
    this.paused = true;
  }
  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }
  play(): Promise<void> {
    return Promise.resolve();
  }
}

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: ((ev?: { error?: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

const origWindow = globalThis.window;
const origAudio = globalThis.Audio;
const origUtterance = globalThis.SpeechSynthesisUtterance;

function installStorage() {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
      key: (i: number) => [...map.keys()][i] ?? null,
      get length() {
        return map.size;
      },
    },
  });
  return map;
}

describe('playbackPrefs persistence', () => {
  let map: Map<string, string>;
  beforeEach(() => {
    map = installStorage();
  });

  it('defaults to 1 and validates allowed speeds', () => {
    assert.equal(loadPlaybackRate(), 1);
    assert.equal(isPlaybackRate(0.8), true);
    assert.equal(isPlaybackRate(1), true);
    assert.equal(isPlaybackRate(1.2), true);
    assert.equal(isPlaybackRate(1.5), false);
  });

  it('saves and loads 0.8x and 1.2x, falling back to 1 on corrupt values', () => {
    savePlaybackRate(0.8);
    assert.equal(loadPlaybackRate(), 0.8);
    savePlaybackRate(1.2);
    assert.equal(loadPlaybackRate(), 1.2);
    map.set(PLAYBACK_RATE_KEY, 'not-a-rate');
    assert.equal(loadPlaybackRate(), 1);
  });
});

describe('playPassage playbackRate forwarding', () => {
  afterEach(() => {
    stopPlayback();
    stopSpeaking();
    FakeAudio.instances = [];
    Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'Audio', { value: origAudio, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: origUtterance,
      configurable: true,
      writable: true,
    });
  });

  it('applies playbackRate to HTMLAudioElement and scales TTS fallback rate', () => {
    const spoken: FakeUtterance[] = [];
    Object.defineProperty(globalThis, 'window', {
      value: {
        speechSynthesis: {
          speaking: false,
          getVoices: () => [{ lang: 'zh-CN', name: 'Xiaoxiao' }],
          cancel: () => {},
          speak: (u: FakeUtterance) => spoken.push(u),
        },
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: FakeUtterance,
      configurable: true,
      writable: true,
    });

    playPassage({
      text: '测试语速',
      audioUrl: './audio/papers/A/script.mp3',
      playbackRate: 0.8,
    });
    const audio = FakeAudio.instances[0];
    assert.equal(audio.playbackRate, 0.8);

    // Fallback to TTS should scale base 0.95 * 0.8 = 0.76
    audio.emit('error');
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].rate, 0.76);

    // Faster rate 1.2 -> 0.95 * 1.2 = 1.14
    playPassage({ text: '快速朗读', playbackRate: 1.2 });
    assert.equal(spoken.length, 2);
    assert.equal(spoken[1].rate, 1.14);
  });
});
