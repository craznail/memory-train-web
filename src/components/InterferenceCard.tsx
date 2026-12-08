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
}

/** v2 抗干扰卡（小插曲）：支持心算、三位数字倒序输入、奇偶速判。 */
export function InterferenceCard({ prompt, task, value, onChange, onSubmit }: Props) {
  const effectiveTask = task ?? { prompt, answer: 0 };
  const meta = interferenceMeta(effectiveTask);
  const choices = effectiveTask.choices;

  return (
    <div className="stack" style={{ gap: 14 }} data-testid="interference" data-kind={meta.kind}>
      <span className="v2-pill intf-pill">
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 17V5l10-2v12" fill="none" stroke="var(--color-primary)" strokeWidth="2.2" />
          <circle cx="6.5" cy="17" r="2.6" fill="var(--color-primary)" />
          <circle cx="16.5" cy="15" r="2.6" fill="var(--color-primary)" />
        </svg>
        {meta.pillLabel}
      </span>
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
              placeholder={meta.placeholder}
              aria-labelledby="intf-eq"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && value.trim()) onSubmit();
              }}
            />
          )}
        </div>
      </div>
      <button type="button" className="btn-gradient btn-cta press" disabled={!value.trim()} onClick={onSubmit}>
        提交
      </button>
    </div>
  );
}
