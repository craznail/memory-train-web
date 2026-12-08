import { useCallback, useEffect, useRef, useState } from 'react';
import hero1x from '../assets/illustrations/hero-elephant-landscape@1x.webp';
import hero2x from '../assets/illustrations/hero-elephant-landscape@2x.webp';
import type { InterferenceTask } from '../types';
import { equationOf, interferenceMeta } from '../lib/interference';

interface Props {
  prompt: string;
  task?: InterferenceTask;
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  /** Optional countdown limit in seconds (e.g. 10s standard, 15s kids; omitted/0 = untimed). */
  timeLimitSec?: number;
}

/** v2 抗干扰卡（小插曲）：支持心算、三位数字倒序输入、奇偶速判，并支持限时倒计时。 */
export function InterferenceCard({ prompt, task, value, onChange, onSubmit, timeLimitSec = 0 }: Props) {
  const effectiveTask = task ?? { prompt, answer: 0 };
  const meta = interferenceMeta(effectiveTask);
  const choices = effectiveTask.choices;
  const timed = timeLimitSec > 0;

  const timerKey = `${prompt}:${timeLimitSec}`;
  const [timerState, setTimerState] = useState<{ key: string; leftMs: number; timedOut: boolean }>(() => ({
    key: timerKey,
    leftMs: timed ? timeLimitSec * 1000 : 0,
    timedOut: false,
  }));

  const submittedRef = useRef(false);
  const onSubmitRef = useRef(onSubmit);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  const commitSubmit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    onSubmitRef.current();
  }, []);

  useEffect(() => {
    submittedRef.current = false;
    if (!timed) return;
    const totalMs = timeLimitSec * 1000;
    const endAt = Date.now() + totalMs;

    let autoTimer: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      if (submittedRef.current) {
        clearInterval(interval);
        return;
      }
      const left = Math.max(0, endAt - Date.now());
      if (left <= 0) {
        clearInterval(interval);
        setTimerState({ key: timerKey, leftMs: 0, timedOut: true });
        autoTimer = setTimeout(() => {
          commitSubmit();
        }, 800);
      } else {
        setTimerState({ key: timerKey, leftMs: left, timedOut: false });
      }
    }, 100);

    return () => {
      clearInterval(interval);
      if (autoTimer) clearTimeout(autoTimer);
    };
  }, [timed, timeLimitSec, timerKey, commitSubmit]);

  const remainingMs = timed
    ? (timerState.key === timerKey ? timerState.leftMs : timeLimitSec * 1000)
    : 0;
  const timedOut = timed && timerState.key === timerKey ? timerState.timedOut : false;
  const remainingSec = timed ? Math.ceil(remainingMs / 1000) : 0;
  const pct = timed ? Math.max(0, Math.min(100, Math.round((remainingMs / (timeLimitSec * 1000)) * 100))) : 0;
  const urgent = timed && remainingSec <= 3;

  return (
    <div className="stack" style={{ gap: 14 }} data-testid="interference" data-kind={meta.kind}>
      <div className="intf-top-row">
        <span className="v2-pill intf-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 17V5l10-2v12" fill="none" stroke="var(--color-primary)" strokeWidth="2.2" />
            <circle cx="6.5" cy="17" r="2.6" fill="var(--color-primary)" />
            <circle cx="16.5" cy="15" r="2.6" fill="var(--color-primary)" />
          </svg>
          {meta.pillLabel}
        </span>
        {timed && (
          <span
            className={`intf-timer-pill${urgent ? ' is-urgent' : ''}`}
            role="timer"
            aria-live="off"
            data-testid="intf-timer"
          >
            {timedOut ? '时间到' : `剩余 ${remainingSec}s`}
          </span>
        )}
      </div>

      {timed && (
        <div
          className="intf-timer-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={timeLimitSec}
          aria-valuenow={remainingSec}
          aria-label="抗干扰倒计时"
        >
          <div className={`intf-timer-fill${urgent ? ' is-urgent' : ''}`} style={{ width: `${pct}%` }} />
        </div>
      )}

      {timedOut && (
        <div className="intf-timeout-banner" role="status" data-testid="intf-timeout">
          时间到，进入答题…
        </div>
      )}

      <div className="card intf-card">
        <img className="intf-img" src={hero1x} srcSet={`${hero1x} 1x, ${hero2x} 2x`} alt="" aria-hidden="true" />
        <div className="intf-body">
          {meta.hint && <p className="intf-hint">{meta.hint}</p>}
          <p className="intf-eq" id="intf-eq">{equationOf(prompt)}</p>
          {choices && choices.length > 0 ? (
            <div className="intf-choices" role="radiogroup" aria-labelledby="intf-eq">
              {choices.map((choice) => {
                const selected = value === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={timedOut}
                    className={selected ? 'intf-choice is-selected press' : 'intf-choice press'}
                    onClick={() => onChange(choice)}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          ) : (
            <input
              className="intf-input"
              type={meta.kind === 'reverse' ? 'text' : 'number'}
              inputMode="numeric"
              disabled={timedOut}
              placeholder={meta.placeholder}
              aria-labelledby="intf-eq"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && value.trim() && !timedOut) commitSubmit();
              }}
            />
          )}
        </div>
      </div>
      <button type="button" className="btn-gradient btn-cta press" disabled={!value.trim() || timedOut} onClick={commitSubmit}>
        提交
      </button>
    </div>
  );
}
