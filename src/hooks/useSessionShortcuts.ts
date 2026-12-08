import { useEffect, useRef } from 'react';

export type ShortcutAction =
  | { kind: 'choice'; index: number }
  | { kind: 'confirm' }
  | { kind: 'play' };

/** Pure key mapper for desktop keyboard shortcuts (REQ-16). */
export function mapSessionShortcutKey(key: string): ShortcutAction | null {
  if (key === '1' || key === '2' || key === '3' || key === '4') {
    return { kind: 'choice', index: Number(key) - 1 };
  }
  if (key === 'Enter') {
    return { kind: 'confirm' };
  }
  if (key === ' ' || key === 'Spacebar') {
    return { kind: 'play' };
  }
  return null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const tag = ((target as { tagName?: string }).tagName ?? '').toUpperCase();
  return tag === 'BUTTON' || tag === 'A';
}

export interface SessionShortcutOptions {
  enabled?: boolean;
  /** Available choices for 1-4 selection (omit when choices are hidden/locked). */
  choices?: readonly string[];
  onSelectChoice?: (choice: string) => void;
  /** Confirm current answer or advance to next step via Enter. */
  onConfirm?: () => void;
  /** Play audio via Space when idle/ready. */
  onPlay?: () => void;
  /** Allow Enter inside an <input> to trigger onConfirm. */
  allowEnterInInput?: boolean;
}

/**
 * Desktop keyboard shortcuts for listening sessions (REQ-16):
 * - 1-4: pick option A/B/C/D
 * - Enter: confirm answer / advance to next question
 * - Space: start audio playback when not focused on a control or text field
 */
export function useSessionShortcuts(options: SessionShortcutOptions): void {
  const ref = useRef(options);
  useEffect(() => {
    ref.current = options;
  });

  const enabled = options.enabled ?? true;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const action = mapSessionShortcutKey(e.key);
      if (!action) return;

      const opts = ref.current;
      const typing = isTypingTarget(e.target);

      if (typing) {
        if (
          action.kind === 'confirm' &&
          opts.allowEnterInInput &&
          opts.onConfirm &&
          ((e.target as { tagName?: string }).tagName ?? '').toUpperCase() === 'INPUT'
        ) {
          e.preventDefault();
          opts.onConfirm();
        }
        return;
      }

      if (action.kind === 'choice') {
        if (!opts.choices || !opts.onSelectChoice) return;
        const picked = opts.choices[action.index];
        if (picked !== undefined) {
          e.preventDefault();
          opts.onSelectChoice(picked);
        }
        return;
      }

      // Let focused buttons/links handle Space/Enter natively to avoid double-triggering.
      if (isInteractiveControl(e.target)) return;

      if (action.kind === 'confirm' && opts.onConfirm) {
        e.preventDefault();
        opts.onConfirm();
        return;
      }

      if (action.kind === 'play' && opts.onPlay) {
        e.preventDefault();
        opts.onPlay();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
