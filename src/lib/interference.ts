/** 「请心算：4 + 7 = ?」 → 「4 + 7 = ?」 */
export function equationOf(prompt: string): string {
  return prompt.replace(/^[^：:]*[：:]\s*/, '').trim();
}
