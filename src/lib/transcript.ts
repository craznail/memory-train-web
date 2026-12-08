export interface TranscriptSegment {
  text: string;
  highlighted: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Split a passage into plain and highlighted segments matching any non-empty keyword.
 * Longest keywords match first so overlapping substrings highlight cleanly.
 */
export function splitTranscriptSegments(
  passage: string,
  highlights: readonly string[] = [],
): TranscriptSegment[] {
  if (!passage) return [];
  const terms = [...new Set(highlights.map((h) => h.trim()).filter((h) => h.length > 0))].sort(
    (a, b) => b.length - a.length,
  );
  if (terms.length === 0) {
    return [{ text: passage, highlighted: false }];
  }

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'g');
  const termSet = new Set(terms);
  const parts = passage.split(pattern).filter((p) => p.length > 0);
  return parts.map((text) => ({
    text,
    highlighted: termSet.has(text),
  }));
}
