import { pickPaperByIndex } from '../data/papers';
import type { AudiencePack } from './audiencePrefs';
import type { Paper } from '../types';

/** Pick two parallel same-difficulty papers for a teach session within the active audience pack. */
export function pickTeachPapers(
  methodId: string,
  audience: AudiencePack = 'general',
): { blindPaper: Paper; replayPaper: Paper } {
  const idx =
    methodId === 'association' || methodId === 'imagery'
      ? 1
      : methodId === 'story' || methodId === 'encoding' || methodId === 'palace'
        ? 2
        : 0;
  const blindPaper = pickPaperByIndex(idx, audience);
  const replayPaper = pickPaperByIndex(idx + 1, audience);
  return { blindPaper, replayPaper };
}
