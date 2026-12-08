export interface CodeEntry {
  digit: string;
  word: string;
  emoji: string;
  hint: string;
}

/** Starter Major-style-ish 0-9 table (product-expandable to 00-99) */
export const CODE_TABLE_0_9: CodeEntry[] = [
  { digit: '0', word: '皮球', emoji: '⚽', hint: '圆圆的零' },
  { digit: '1', word: '铅笔', emoji: '✏️', hint: '细长像 1' },
  { digit: '2', word: '鸭子', emoji: '🦆', hint: '侧看像 2' },
  { digit: '3', word: '耳朵', emoji: '👂', hint: '两弯像 3' },
  { digit: '4', word: '帆船', emoji: '⛵', hint: '三角帆像 4' },
  { digit: '5', word: '钩子', emoji: '🪝', hint: '弯钩像 5' },
  { digit: '6', word: '勺子', emoji: '🥄', hint: '勺把像 6' },
  { digit: '7', word: '拐杖', emoji: '🦯', hint: '拐角像 7' },
  { digit: '8', word: '眼镜', emoji: '👓', hint: '两圈像 8' },
  { digit: '9', word: '气球', emoji: '🎈', hint: '线垂像 9' },
];

/** Representative 00-99 two-digit preview examples for advanced learners */
export const CODE_TABLE_ADVANCED_PREVIEW: readonly CodeEntry[] = [
  { digit: '00', word: '望远镜', emoji: '🔭', hint: '双圈像 00' },
  { digit: '11', word: '筷子', emoji: '🥢', hint: '两根直直像 11' },
  { digit: '14', word: '钥匙', emoji: '🔑', hint: '谐音“钥匙”' },
  { digit: '28', word: '荷花', emoji: '🪷', hint: '谐音“二八莲花”' },
  { digit: '35', word: '珊瑚', emoji: '🪸', hint: '谐音“珊瑚”' },
  { digit: '42', word: '柿子', emoji: '🍅', hint: '谐音“柿子”' },
  { digit: '56', word: '蜗牛', emoji: '🐌', hint: '谐音“蜗牛”' },
  { digit: '68', word: '喇叭', emoji: '🎺', hint: '谐音“喇叭”' },
  { digit: '79', word: '气球棒', emoji: '🎈', hint: '7 拐杖绑 9 气球' },
  { digit: '88', word: '麻花', emoji: '🥨', hint: '双圈交错像 88' },
];

export type DrillMode = 'digitToImage' | 'imageToDigit' | 'listenDigits';

export function randomDrill(mode: DrillMode, n = 6) {
  const shuffled = [...CODE_TABLE_0_9].sort(() => Math.random() - 0.5).slice(0, n);
  return shuffled.map((e) => ({
    prompt: mode === 'digitToImage' ? e.digit : e.word,
    answer: e.digit,
    entry: e,
  }));
}

export interface DigitStringDrill {
  digits: string;
  scenario: string;
  spokenText: string;
  chain: CodeEntry[];
}

const DIGIT_SCENARIOS = [
  '房间号',
  '快递取件码',
  '会议室密码',
  '车厢座位号',
  '订单尾号',
  '储物柜编号',
] as const;

export function formatDigitChain(
  digits: string,
  table: readonly CodeEntry[] = CODE_TABLE_0_9,
): CodeEntry[] {
  const map = new Map(table.map((e) => [e.digit, e]));
  return [...digits]
    .map((d) => map.get(d))
    .filter((e): e is CodeEntry => Boolean(e));
}

export function generateDigitStringDrill(
  len = 4,
  rand: () => number = Math.random,
  table: readonly CodeEntry[] = CODE_TABLE_0_9,
): DigitStringDrill {
  const safeLen = Math.max(4, Math.min(6, Math.round(len)));
  let digits = '';
  for (let i = 0; i < safeLen; i++) {
    digits += String(Math.floor(rand() * 10));
  }
  const scenario = DIGIT_SCENARIOS[Math.floor(rand() * DIGIT_SCENARIOS.length)];
  const spaced = [...digits].join('、');
  return {
    digits,
    scenario,
    spokenText: `请用编码意象记住这串${scenario}：${spaced}。`,
    chain: formatDigitChain(digits, table),
  };
}
