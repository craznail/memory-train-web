import type {
  AnswerRecord,
  Paper,
  QuestionCategory,
  ScoreBreakdown,
  WeakCategory,
  PracticeSummary,
  CategoryStat,
} from '../types';

const ALL_WEAK: WeakCategory[] = ['人物', '时间', '地点', '任务', '数字'];

const CN_DIGIT: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseChineseInt(token: string): string {
  if (!token) return token;
  if (token.includes('十')) {
    const [tensPart, onesPart] = token.split('十');
    const tens = tensPart ? CN_DIGIT[tensPart] : 1;
    const ones = onesPart ? CN_DIGIT[onesPart] : 0;
    if (tens !== undefined && ones !== undefined) {
      return String(tens * 10 + ones);
    }
  }
  let out = '';
  for (const ch of token) {
    const d = CN_DIGIT[ch];
    if (d === undefined) return token;
    out += String(d);
  }
  return out;
}

/**
 * Normalize an answer for comparison:
 * - strip whitespace and punctuation
 * - normalize time formats (9:00 / 9点整 → 9点; 8:30 / 八点半 / 八点三十分 → 8点30分)
 * - unify Chinese numerals (两/三/十二/二十五) with Arabic digits
 */
export function normalizeAnswer(s: string): string {
  let out = s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    // Normalize HH:MM / HH：MM before stripping colons
    .replace(/(\d{1,2})[:：](\d{2})/g, (_m, h: string, min: string) => {
      const hh = Number(h);
      const mm = Number(min);
      if (mm === 0) return `${hh}点`;
      return `${hh}点${mm}分`;
    })
    // Strip common Chinese/English punctuation
    .replace(/[，。、,.;；:：!！?？\-—()（）「」『』""''·]/g, '')
    // Convert Chinese numerals (1-3 char sequences like 三, 十二, 二十五, 八)
    .replace(/[零〇一二两三四五六七八九十]+/g, (m) => parseChineseInt(m))
    // Normalize spoken time suffixes
    .replace(/(\d{1,2})点整/g, '$1点')
    .replace(/(\d{1,2})点半/g, '$1点30分')
    .replace(/(\d{1,2})点0(\d)分?/g, '$1点$2分')
    .replace(/(\d{1,2})点(\d{2})(?!分)/g, '$1点$2分');

  // Remove leading zeros on pure hour/minute numbers such as 09点 -> 9点
  out = out.replace(/(^|[^\d])0(\d)(?=[点分])/g, '$1$2');
  return out;
}

export function isAnswerCorrect(userAnswer: string, correct: string): boolean {
  const rawU = userAnswer.trim().replace(/\s+/g, '').toLowerCase();
  const rawC = correct.trim().replace(/\s+/g, '').toLowerCase();
  if (!rawU) return false;
  if (rawU === rawC) return true;

  const u = normalizeAnswer(userAnswer);
  const c = normalizeAnswer(correct);
  if (!u || !c) return false;
  if (u === c) return true;

  // Allow user response that contains the full normalized answer (e.g. "在市图书馆东门"),
  // while blocking full-passage copy/paste cheating.
  if (c.length >= 2 && u.includes(c)) {
    return u.length <= Math.max(Math.ceil(c.length * 2.5), c.length + 6);
  }

  // Partial answer must cover at least 60% of the normalized correct answer and >= 2 chars
  // so single-character guesses like "点" or "小" never pass.
  if (u.length >= 2 && c.includes(u)) {
    return u.length / c.length >= 0.6;
  }

  return false;
}

export function gradeAnswers(
  paper: Paper,
  answers: Record<string, string>,
): AnswerRecord[] {
  return paper.questions.map((q) => {
    const userAnswer = answers[q.id] ?? '';
    const missed = !userAnswer.trim();
    const correct = !missed && isAnswerCorrect(userAnswer, q.answer);
    return {
      questionId: q.id,
      userAnswer,
      correct,
      missed,
      category: q.category,
    };
  });
}

export function computeCategoryStats(records: AnswerRecord[]): CategoryStat[] {
  return ALL_WEAK.map((category) => {
    const inCat = records.filter((r) => r.category === category);
    return {
      category,
      correct: inCat.filter((r) => r.correct).length,
      total: inCat.length,
    };
  });
}

export function computeWeakPoints(records: AnswerRecord[]): WeakCategory[] {
  const wrongCats = new Set<WeakCategory>();
  for (const r of records) {
    if (!r.correct) {
      if (ALL_WEAK.includes(r.category as WeakCategory)) {
        wrongCats.add(r.category as WeakCategory);
      }
    }
  }
  return ALL_WEAK.filter((c) => wrongCats.has(c));
}

/**
 * Score = overall + auditory + anti-interference.
 * auditory: % correct on questions (0–100)
 * antiInterference: 100 if math correct (or skipped/N/A), else 0–50 stub
 * overall: weighted average
 */
export function computeTestScore(
  paper: Paper,
  records: AnswerRecord[],
  interferenceCorrect: boolean | null,
): ScoreBreakdown {
  const total = records.length || 1;
  const correctCount = records.filter((r) => r.correct).length;
  const auditory = Math.round((correctCount / total) * 100);

  let antiInterference = 100;
  if (paper.withInterference && interferenceCorrect !== null) {
    antiInterference = interferenceCorrect ? 100 : 40;
  }

  const overall = Math.round(auditory * 0.7 + antiInterference * 0.3);

  return {
    overall,
    auditory,
    antiInterference,
    weakPoints: computeWeakPoints(records),
    date: new Date().toISOString(),
    paperId: paper.id,
    categoryStats: computeCategoryStats(records),
    interferencePassed: interferenceCorrect,
  };
}

export function summarizePractice(records: AnswerRecord[]): PracticeSummary {
  const correct = records.filter((r) => r.correct).length;
  const missed = records.filter((r) => r.missed).length;
  const wrong = records.filter((r) => !r.correct && !r.missed).length;
  return {
    correct,
    wrong,
    missed,
    total: records.length,
    records,
  };
}

export function categoryLabel(c: QuestionCategory): string {
  return c;
}

/**
 * Report「弱项」: the two lowest-accuracy categories that were actually asked.
 * Ties keep the fixed category order (人物/时间/地点/任务/数字). Categories with
 * 100% accuracy are never listed as weak.
 */
export function weakestTwo(
  stats: readonly CategoryStat[],
): { category: WeakCategory; pct: number }[] {
  return stats
    .filter((s) => s.total > 0)
    .map((s, i) => ({ category: s.category, pct: Math.round((s.correct / s.total) * 100), i }))
    .filter((s) => s.pct < 100)
    .sort((a, b) => a.pct - b.pct || a.i - b.i)
    .slice(0, 2)
    .map(({ category, pct }) => ({ category, pct }));
}

export function categoryPct(s: CategoryStat): number {
  return s.total ? Math.round((s.correct / s.total) * 100) : 0;
}
