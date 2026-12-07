import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { playPassage, stopPlayback, type PlayStatus } from './audio.ts';
import { isTtsSupported, speak, stopSpeaking } from './tts.ts';

type Listener = (ev?: unknown) => void;

class FakeAudio {
  static instances: FakeAudio[] = [];
  src: string;
  preload = '';
  duration = 10;
  currentTime = 0;
  paused = false;
  playReject: Error | null = null;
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

  emit(type: string, ev?: unknown) {
    const list = this.listeners.get(type) ?? [];
    const remaining: { fn: Listener; once: boolean }[] = [];
    for (const item of list) {
      item.fn(ev);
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
    if (this.playReject) return Promise.reject(this.playReject);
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

function restoreGlobals() {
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
}

afterEach(restoreGlobals);

describe('audio & tts fallback', () => {
  it('keeps PlayStatus as error (fallback hint visible) when MP3 fails and TTS speaks', () => {
    const spoken: FakeUtterance[] = [];
    const speechSynthesis = {
      speaking: false,
      getVoices: () => [{ lang: 'zh-CN', name: 'Xiaoxiao' }],
      cancel: () => {},
      speak: (u: FakeUtterance) => {
        spoken.push(u);
      },
    };
    Object.defineProperty(globalThis, 'window', {
      value: { speechSynthesis },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: FakeUtterance,
      configurable: true,
      writable: true,
    });

    const statuses: PlayStatus[] = [];
    let ended = 0;
    playPassage({
      text: '测试句子',
      audioUrl: './audio/papers/A/script.mp3',
      onStatus: (s) => statuses.push(s),
      onEnd: () => {
        ended += 1;
      },
    });

    assert.deepEqual(statuses, ['loading']);
    const audio = FakeAudio.instances[0];
    audio.emit('error');

    // Status stays 'error' (not immediately overwritten by 'playing') so UI shows fallback hint.
    assert.deepEqual(statuses, ['loading', 'error']);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].lang, 'zh-CN');

    spoken[0].onend?.();
    assert.deepEqual(statuses, ['loading', 'error', 'ended']);
    assert.equal(ended, 1);
  });

  it('transitions to tts_unavailable and still advances when speechSynthesis is absent', async () => {
    Object.defineProperty(globalThis, 'window', { value: {}, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    assert.equal(isTtsSupported(), false);

    let errReason: string | undefined;
    let ended = 0;
    const ok = speak('测试', {
      unavailableDelayMs: 20,
      onError: (r) => {
        errReason = r;
      },
      onEnd: () => {
        ended += 1;
      },
    });
    assert.equal(ok, false);
    assert.equal(errReason, 'unsupported');
    assert.equal(ended, 0);

    await new Promise((r) => setTimeout(r, 40));
    assert.equal(ended, 1);
  });

  it('does not trigger fallback TTS or onEnd after stopPlayback cancels active audio', () => {
    const spoken: FakeUtterance[] = [];
    const speechSynthesis = {
      speaking: false,
      getVoices: () => [],
      cancel: () => {},
      speak: (u: FakeUtterance) => spoken.push(u),
    };
    Object.defineProperty(globalThis, 'window', {
      value: { speechSynthesis },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'Audio', { value: FakeAudio, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: FakeUtterance,
      configurable: true,
      writable: true,
    });

    const statuses: PlayStatus[] = [];
    let ended = 0;
    playPassage({
      text: '测试中断',
      audioUrl: './audio/papers/A/script.mp3',
      onStatus: (s) => statuses.push(s),
      onEnd: () => {
        ended += 1;
      },
    });

    const audio = FakeAudio.instances[0];
    stopPlayback();
    // Simulate WebView firing error after stopPlayback clears src
    audio.emit('error');
    audio.emit('ended');

    assert.deepEqual(statuses, ['loading']);
    assert.equal(spoken.length, 0);
    assert.equal(ended, 0);
  });
});
