import { useCallback, useEffect, useRef, useState } from 'react';
import type { Paper, SessionPhase, TrackMode } from '../types';
import { playPassage, readingDurationSec, stopPlayback, type PlayStatus } from '../lib/audio';
import {
  COACH_TIPS,
  estimateDurationMs,
  loadCoachEnabled,
  saveCoachEnabled,
  tipForProgress,
} from '../lib/coach';
import { isInterferenceCorrect } from '../lib/interference';

export interface UseListenSessionOptions {
  paper: Paper;
  /** Optional second same-difficulty paper used in teach pass 2 (REQ-09). */
  replayPaper?: Paper;
  mode: TrackMode;
  enableInterference?: boolean;
  /** Mid-listen coach for practice/daily; formal test locks off coach for comparability */
  enableCoach?: boolean;
  /** Playback rate multiplier (defaults to 1 in formal test mode). */
  playbackRate?: number;
}

/**
 * Shared listen state machine:
 * ready → playing → [coach_review] → [interference] → answering
 * Teach: ready → playing → answering → explain → replay_ready → replaying → answering → compare
 */
export function useListenSession({
  paper,
  replayPaper,
  mode,
  enableInterference,
  enableCoach,
  playbackRate = 1,
}: UseListenSessionOptions) {
  const withInterference =
    enableInterference ?? (mode === 'test' && paper.withInterference);
  const coachAllowed = enableCoach ?? (mode !== 'teach' && mode !== 'test');

  const [phase, setPhase] = useState<SessionPhase>('ready');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentQ, setCurrentQ] = useState(0);
  const [interferenceInput, setInterferenceInput] = useState('');
  const [interferenceCorrect, setInterferenceCorrect] = useState<boolean | null>(
    null,
  );
  const [playedOnce, setPlayedOnce] = useState(false);
  const [teachPass, setTeachPass] = useState<1 | 2>(1);
  const [blindScoreHint, setBlindScoreHint] = useState<number | null>(null);
  const [playStatus, setPlayStatus] = useState<PlayStatus>('idle');
  const [playProgress, setPlayProgress] = useState(0);
  /** practice-only: replaying the passage while staying in the current phase */
  const [listeningAgain, setListeningAgain] = useState(false);
  /** REQ-12: count of explicit "再听一遍" replays in practice/daily */
  const [replayCount, setReplayCount] = useState(0);

  /** REQ-06: Audio/TTS failure fallback & timed silent reading */
  const [audioFailed, setAudioFailed] = useState(false);
  const [readingFallback, setReadingFallback] = useState(false);
  const [readingTotalSec, setReadingTotalSec] = useState(0);
  const [readingRemainingSec, setReadingRemainingSec] = useState(0);
  const [usedReadingFallback, setUsedReadingFallback] = useState(false);
  const readingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPlayWasReplayRef = useRef(false);
  const readingForListenAgainRef = useRef(false);

  const activePaper = mode === 'teach' && teachPass === 2 && replayPaper ? replayPaper : paper;

  const [coachEnabled, setCoachEnabledState] = useState(() =>
    coachAllowed ? loadCoachEnabled() : false,
  );
  const [coachTip, setCoachTip] = useState<string | null>(null);
  const [coachShownTips, setCoachShownTips] = useState<string[]>([]);
  const coachShownRef = useRef<string[]>([]);
  const coachEnabledRef = useRef(coachEnabled);

  const paperIdRef = useRef(paper.id);

  const clearReadingTimer = useCallback(() => {
    if (readingTimerRef.current) {
      clearInterval(readingTimerRef.current);
      readingTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    coachEnabledRef.current = coachEnabled;
  }, [coachEnabled]);

  const setCoachEnabled = useCallback(
    (on: boolean) => {
      if (!coachAllowed) return;
      setCoachEnabledState(on);
      saveCoachEnabled(on);
      if (!on) setCoachTip(null);
    },
    [coachAllowed],
  );

  const goAfterPlay = useCallback(() => {
    const tips = coachShownRef.current;
    if (coachAllowed && coachEnabledRef.current && tips.length > 0) {
      setCoachShownTips([...tips]);
      setPhase('coach_review');
      return;
    }
    if (withInterference && mode !== 'teach') {
      setPhase('interference');
    } else {
      setPhase('answering');
      setCurrentQ(0);
    }
  }, [coachAllowed, withInterference, mode]);

  const finishCoachReview = useCallback(() => {
    if (withInterference && mode !== 'teach') {
      setPhase('interference');
    } else {
      setPhase('answering');
      setCurrentQ(0);
    }
  }, [withInterference, mode]);

  useEffect(() => {
    if (paperIdRef.current !== paper.id) {
      paperIdRef.current = paper.id;
      stopPlayback();
      clearReadingTimer();
      setPhase('ready');
      setAnswers({});
      setCurrentQ(0);
      setInterferenceInput('');
      setInterferenceCorrect(null);
      setPlayedOnce(false);
      setTeachPass(1);
      setBlindScoreHint(null);
      setPlayStatus('idle');
      setPlayProgress(0);
      setListeningAgain(false);
      setReplayCount(0);
      setAudioFailed(false);
      setReadingFallback(false);
      setReadingTotalSec(0);
      setReadingRemainingSec(0);
      setUsedReadingFallback(false);
      setCoachTip(null);
      setCoachShownTips([]);
      coachShownRef.current = [];
    }
  }, [paper.id, clearReadingTimer]);

  useEffect(
    () => () => {
      stopPlayback();
      clearReadingTimer();
    },
    [clearReadingTimer],
  );

  const onCoachProgress = useCallback(
    (ratio: number) => {
      if (!coachAllowed || !coachEnabledRef.current) return;
      const tip = tipForProgress(ratio);
      setCoachTip(tip);
      if (!coachShownRef.current.includes(tip)) {
        coachShownRef.current = [...coachShownRef.current, tip];
      }
    },
    [coachAllowed],
  );

  const startPlay = useCallback(
    (isReplay = false, forceRetry = false) => {
      if (!forceRetry && !isReplay && playedOnce && mode !== 'teach') return;
      clearReadingTimer();
      lastPlayWasReplayRef.current = isReplay;
      readingForListenAgainRef.current = false;
      setAudioFailed(false);
      setReadingFallback(false);
      setPhase(isReplay ? 'replaying' : 'playing');
      setPlayStatus('loading');
      setPlayProgress(0);
      setCoachTip(null);
      if (!isReplay) {
        coachShownRef.current = [];
        setCoachShownTips([]);
        if (coachAllowed && coachEnabledRef.current) {
          setCoachTip(COACH_TIPS[0]);
          coachShownRef.current = [COACH_TIPS[0]];
        }
      }
      const targetPaper = isReplay && replayPaper ? replayPaper : paper;
      const estimated = estimateDurationMs(targetPaper.passage);
      const effectiveRate = mode === 'test' ? 1 : playbackRate;
      playPassage({
        text: targetPaper.passage,
        audioUrl: targetPaper.audioUrl,
        estimatedDurationMs: estimated,
        playbackRate: effectiveRate,
        onStatus: setPlayStatus,
        onProgress: (ratio) => {
          setPlayProgress(ratio);
          if (!isReplay) onCoachProgress(ratio);
        },
        onFallbackRequired: () => {
          setCoachTip(null);
          setAudioFailed(true);
        },
        onEnd: () => {
          setPlayProgress(1);
          setCoachTip(null);
          setAudioFailed(false);
          if (isReplay) {
            setPhase('answering');
            setCurrentQ(0);
            return;
          }
          setPlayedOnce(true);
          goAfterPlay();
        },
      });
    },
    [
      paper,
      replayPaper,
      playedOnce,
      mode,
      playbackRate,
      coachAllowed,
      onCoachProgress,
      goAfterPlay,
      clearReadingTimer,
    ],
  );

  /** Practice only: 再听一遍 — replay without resetting phase, answers or question index. */
  const listenAgain = useCallback(
    (forceRetry = false) => {
      if (mode !== 'practice' || !playedOnce || listeningAgain) return;
      clearReadingTimer();
      readingForListenAgainRef.current = true;
      if (!forceRetry) {
        setReplayCount((c) => c + 1);
      }
      setAudioFailed(false);
      setReadingFallback(false);
      setListeningAgain(true);
      setPlayStatus('loading');
      setPlayProgress(0);
      playPassage({
        text: paper.passage,
        audioUrl: paper.audioUrl,
        estimatedDurationMs: estimateDurationMs(paper.passage),
        playbackRate,
        onStatus: setPlayStatus,
        onProgress: setPlayProgress,
        onFallbackRequired: () => {
          setListeningAgain(false);
          setAudioFailed(true);
        },
        onEnd: () => {
          setPlayProgress(1);
          setListeningAgain(false);
          setAudioFailed(false);
        },
      });
    },
    [mode, playedOnce, listeningAgain, paper.passage, paper.audioUrl, playbackRate, clearReadingTimer],
  );

  const retryPlay = useCallback(() => {
    if (readingForListenAgainRef.current) {
      listenAgain(true);
      return;
    }
    startPlay(lastPlayWasReplayRef.current, true);
  }, [listenAgain, startPlay]);

  const finishTimedReading = useCallback(() => {
    clearReadingTimer();
    setReadingFallback(false);
    setAudioFailed(false);
    setPlayStatus('ended');
    setPlayProgress(1);
    if (readingForListenAgainRef.current) {
      readingForListenAgainRef.current = false;
      setListeningAgain(false);
      return;
    }
    if (lastPlayWasReplayRef.current) {
      setPhase('answering');
      setCurrentQ(0);
      return;
    }
    setPlayedOnce(true);
    goAfterPlay();
  }, [clearReadingTimer, goAfterPlay]);

  const startTimedReading = useCallback(() => {
    stopPlayback();
    clearReadingTimer();
    const targetPaper = lastPlayWasReplayRef.current && replayPaper ? replayPaper : paper;
    const total = readingDurationSec(targetPaper.passage);
    setAudioFailed(false);
    setReadingFallback(true);
    setUsedReadingFallback(true);
    setReadingTotalSec(total);
    setReadingRemainingSec(total);

    const endAt = Date.now() + total * 1000;
    readingTimerRef.current = setInterval(() => {
      const leftMs = endAt - Date.now();
      if (leftMs <= 0) {
        finishTimedReading();
      } else {
        setReadingRemainingSec(Math.ceil(leftMs / 1000));
      }
    }, 200);
  }, [paper, replayPaper, clearReadingTimer, finishTimedReading]);

  const submitInterference = useCallback(() => {
    const ok = isInterferenceCorrect(paper.interference, interferenceInput);
    setInterferenceCorrect(ok);
    setPhase('answering');
    setCurrentQ(0);
  }, [interferenceInput, paper.interference]);

  const setAnswer = useCallback((qid: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [qid]: value }));
  }, []);

  const nextQuestion = useCallback(() => {
    if (currentQ < activePaper.questions.length - 1) {
      setCurrentQ((q) => q + 1);
    } else {
      setPhase('feedback');
    }
  }, [currentQ, activePaper.questions.length]);

  const goToResult = useCallback(() => setPhase('result'), []);

  const goExplain = useCallback(() => setPhase('explain'), []);

  const goReplayReady = useCallback(() => {
    setTeachPass(2);
    setAnswers({});
    setCurrentQ(0);
    setAudioFailed(false);
    setReadingFallback(false);
    setPhase('replay_ready');
  }, []);

  const startReplay = useCallback(() => {
    startPlay(true);
  }, [startPlay]);

  const goCompare = useCallback(() => setPhase('compare'), []);

  const recordBlindHint = useCallback((score: number) => {
    setBlindScoreHint(score);
  }, []);

  return {
    phase,
    setPhase,
    answers,
    setAnswer,
    currentQ,
    setCurrentQ,
    interferenceInput,
    setInterferenceInput,
    interferenceCorrect,
    playedOnce,
    teachPass,
    blindScoreHint,
    withInterference,
    playStatus,
    playProgress,
    audioFailed,
    readingFallback,
    readingRemainingSec,
    readingTotalSec,
    usedReadingFallback,
    retryPlay,
    startTimedReading,
    finishTimedReading,
    coachAllowed,
    coachEnabled,
    setCoachEnabled,
    coachTip,
    coachShownTips,
    finishCoachReview,
    startPlay,
    listeningAgain,
    replayCount,
    listenAgain,
    submitInterference,
    nextQuestion,
    goToResult,
    goExplain,
    goReplayReady,
    startReplay,
    goCompare,
    recordBlindHint,
  };
}
