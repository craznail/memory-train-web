import { useMemo, useState } from 'react';
import { splitTranscriptSegments } from '../../lib/transcript';

interface PassageTranscriptProps {
  passage: string;
  /** Keywords (such as answers) to softly highlight inside the transcript. */
  highlights?: readonly string[];
  label?: string;
  defaultOpen?: boolean;
}

export function PassageTranscript({
  passage,
  highlights = [],
  label = '查看听力原文',
  defaultOpen = false,
}: PassageTranscriptProps) {
  const [open, setOpen] = useState(defaultOpen);
  const segments = useMemo(
    () => splitTranscriptSegments(passage, highlights),
    [passage, highlights],
  );

  if (!passage) return null;

  return (
    <section className="card pt-card" data-testid="passage-transcript">
      <button
        type="button"
        className="pt-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="pt-toggle-label">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M5 4h11l3 3v13H5V4z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M9 10h6M9 14h6M9 18h4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          {open ? '收起听力原文' : label}
        </span>
        <svg
          className={open ? 'pt-chev is-open' : 'pt-chev'}
          width="14"
          height="14"
          viewBox="0 0 12 12"
          aria-hidden="true"
        >
          <path
            d="M2.5 4.25L6 7.75l3.5-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div className="pt-body" data-testid="passage-transcript-body">
          <p className="pt-text">
            {segments.map((seg, i) =>
              seg.highlighted ? (
                <mark key={i} className="pt-mark">
                  {seg.text}
                </mark>
              ) : (
                <span key={i}>{seg.text}</span>
              ),
            )}
          </p>
          {highlights.length > 0 && (
            <div className="muted pt-hint">高亮部分对应题目关键信息</div>
          )}
        </div>
      )}
    </section>
  );
}
