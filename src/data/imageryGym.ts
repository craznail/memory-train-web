export interface ImageryRound {
  id: string;
  left: string;
  right: string;
  /** Exaggerated option prompts */
  options: string[];
  /** Index of best exaggerated option (for tip); free text also scored by rules */
  bestOption: number;
}

export const IMAGERY_ROUNDS: ImageryRound[] = [
  {
    id: 'r1',
    left: '图书馆',
    right: '闹钟',
    options: [
      '图书馆门口立着一座会走路的巨大闹钟',
      '图书馆和闹钟都是学习用品',
      '早上在图书馆看了看时间',
    ],
    bestOption: 0,
  },
  {
    id: 'r2',
    left: '合同',
    right: '鸭子',
    options: [
      '一只鸭子叼着两份合同游过喷泉',
      '合同里提到了鸭子',
      '鸭子和合同都是名词',
    ],
    bestOption: 0,
  },
  {
    id: 'r3',
    left: '高铁',
    right: '草莓',
    options: [
      '高铁车头变成草莓味，沿途洒下一串粉红车厢',
      '高铁上吃了草莓',
      '两者都很快',
    ],
    bestOption: 0,
  },
  {
    id: 'r4',
    left: '医生',
    right: '月亮',
    options: [
      '医生站在月亮上给星星听诊，听诊器垂到地球',
      '医生晚上加班看到月亮',
      '医生和月亮都让人安心',
    ],
    bestOption: 0,
  },
  {
    id: 'r5',
    left: '钥匙',
    right: '火山',
    options: [
      '一把滚烫的钥匙插进火山口，岩浆变成锁孔',
      '钥匙掉进了火山附近',
      '钥匙和火山都很危险',
    ],
    bestOption: 0,
  },
  {
    id: 'r6',
    left: '会议室',
    right: '企鹅',
    options: [
      '一群打着领带的企鹅踩着冰块滑进会议室抢话筒',
      '会议室的空调开得像南极',
      '企鹅和会议室没有关系',
    ],
    bestOption: 0,
  },
  {
    id: 'r7',
    left: '快递',
    right: '降落伞',
    options: [
      '巨大的快递箱撑开彩色降落伞，精准砸进我家阳台',
      '快递员送货速度很快',
      '降落伞是从快递买的',
    ],
    bestOption: 0,
  },
  {
    id: 'r8',
    left: '飞机',
    right: '面条',
    options: [
      '飞机在云层里甩出两根巨型面条当跑道滑行',
      '在飞机上吃了一碗面条',
      '飞机和面条都很长',
    ],
    bestOption: 0,
  },
  {
    id: 'r9',
    left: '书包',
    right: '火箭',
    options: [
      '书包背后喷出蓝色火焰，像火箭一样拖着课本冲上天',
      '书包上印着火箭图案',
      '火箭能装下很多书包',
    ],
    bestOption: 0,
  },
  {
    id: 'r10',
    left: '咖啡',
    right: '闪电',
    options: [
      '刚倒进杯里的咖啡噼啪冒出金色闪电，把杯盖顶飞',
      '喝完咖啡像闪电一样精神',
      '咖啡和闪电都能提神',
    ],
    bestOption: 0,
  },
  {
    id: 'r11',
    left: '冰箱',
    right: '吉他',
    options: [
      '冰箱门一拉开，里面蹦出抱着吉他的雪人疯狂弹唱',
      '冰箱旁边靠着一把吉他',
      '冰箱和吉他都在客厅',
    ],
    bestOption: 0,
  },
  {
    id: 'r12',
    left: '火车',
    right: '西瓜',
    options: [
      '整列绿皮火车变成了巨型西瓜，车轮滚出一地红汁',
      '坐火车时带了个西瓜',
      '火车和西瓜都是绿色的',
    ],
    bestOption: 0,
  },
  {
    id: 'r13',
    left: '电话',
    right: '鲸鱼',
    options: [
      '铃声一响，听筒里喷出一头蓝色鲸鱼在客厅里漂浮',
      '打电话约朋友去看鲸鱼',
      '鲸鱼发出的声音像电话',
    ],
    bestOption: 0,
  },
  {
    id: 'r14',
    left: '雨伞',
    right: '恐龙',
    options: [
      '暴龙撑着一把迷你粉红雨伞，踮着脚尖跳过水洼',
      '雨伞上画着小恐龙',
      '恐龙时代也会下雨',
    ],
    bestOption: 0,
  },
  {
    id: 'r15',
    left: '闹钟',
    right: '钢琴',
    options: [
      '闹钟一响，琴键像喷泉一样弹起把整间屋子震得晃动',
      '闹钟铃声是钢琴曲',
      '早上听完闹钟去练钢琴',
    ],
    bestOption: 0,
  },
];

export interface ShuffledOptions {
  options: string[];
  bestIndex: number;
}

/** Shuffle option display order so the best answer is never predictably index 0. */
export function shuffledRoundOptions(
  round: ImageryRound,
  rand: () => number = Math.random,
): ShuffledOptions {
  const indexed = round.options.map((text, idx) => ({
    text,
    isBest: idx === round.bestOption,
  }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return {
    options: indexed.map((item) => item.text),
    bestIndex: indexed.findIndex((item) => item.isBest),
  };
}

export interface ImageryScore {
  concrete: boolean;
  exaggerated: boolean;
  action: boolean;
  hasPairWords: boolean;
  pass: boolean;
  tip: string;
}

const EXAGGERATED_RE =
  /巨大|巨型|迷你|微型|发光|冒烟|喷火|爆炸|融化|漂浮|会走路|长出|冲破|变成|倒立|滚烫|结冰|像山|震得|冲上天|垂到|洒满|洒下|骑着|叼着|顶在|顶飞|喷出|飞上|飞起|游过|站上|站在|插进|踩着|甩出|蹦出|疯狂|砸进|撑开|滚出|踮着|闪电|火焰/;

const ACTION_RE =
  /着|成|到|过|在|把|让|被|变|插|游|飞|站|洒|骑|叼|顶|喷|抓|推|拉|跳|跑|冲|撞|吃|吞|抱|扛|甩|戴|踩|砸|撑|滚|晃|弹|划|滑|抢/;

/** Rule score: prefer concrete nouns + pair words + exaggeration cues + verbs */
export function scoreImageryText(
  text: string,
  pair?: { left: string; right: string },
): ImageryScore {
  const t = text.trim();
  const concrete = t.length >= 8;
  const exaggerated = EXAGGERATED_RE.test(t);
  const action = ACTION_RE.test(t);
  const hasPairWords = pair ? t.includes(pair.left) && t.includes(pair.right) : true;
  const pass = concrete && hasPairWords && (exaggerated || action) && t.length >= 10;

  let tip = '过关！画面具体又有冲击力。';
  if (!hasPairWords && pair) {
    tip = `试着把「${pair.left}」和「${pair.right}」两个词都写进同一个画面里。`;
  } else if (!concrete || t.length < 10) {
    tip = '再补充一点细节（比如大小、颜色、声音），让画面更像电影镜头。';
  } else if (!exaggerated && !action) {
    tip = '加上夸张变化或具体动作（如“巨大”“飞起”“撞进”“变成”），大脑会记得更牢。';
  } else if (!pass) {
    tip = '再加一点荒诞夸张的互动动作试试看。';
  }

  return { concrete, exaggerated, action, hasPairWords, pass, tip };
}
