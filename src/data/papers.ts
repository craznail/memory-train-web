import { assetUrl } from '../lib/assetUrl';
import type { Paper, PaperLevel } from '../types';
import { BANK_PAPERS } from './paperBank';

/** 2–3 parallel fixed papers: same structure/difficulty, different content */
const CORE_PAPERS: Paper[] = [
  {
    id: 'paper-a',
    level: 'medium',
    methods: ['chunking', 'association', 'story'],
    audioUrl: assetUrl('audio/papers/A/script.mp3'),
    title: '第 1 套 · 周末安排',
    passage:
      '周六上午九点，小李约了同事小王在市图书馆门口见面。他们先在二楼讨论室讨论下周的项目方案，中午去附近的面馆吃午餐，饭后小王把一份会议记录交给小李。下午两人再去健身房锻炼一小时。',
    chunks: [
      { label: '时间', text: '周六上午九点' },
      { label: '人物', text: '小李、小王' },
      { label: '地点', text: '市图书馆门口' },
      { label: '任务', text: '讨论方案 → 午餐 → 交记录 → 健身' },
      { label: '数字', text: '锻炼一小时' },
    ],
    withInterference: true,
    interference: { prompt: '请心算：4 + 7 = ?', answer: 11 },
    questions: [
      {
        id: 'a-q1',
        prompt: '他们几点见面？',
        answer: '上午九点',
        choices: ['上午八点', '上午九点', '下午三点', '中午十二点'],
        category: '时间',
      },
      {
        id: 'a-q2',
        prompt: '小李约了谁？',
        answer: '小王',
        choices: ['小张', '小王', '小陈', '小赵'],
        category: '人物',
      },
      {
        id: 'a-q3',
        prompt: '他们在哪里见面？',
        answer: '市图书馆门口',
        choices: ['公司门口', '市图书馆门口', '二楼讨论室', '附近的面馆'],
        category: '地点',
      },
      {
        id: 'a-q4',
        prompt: '见面后首先做什么？',
        answer: '讨论项目方案',
        choices: ['去吃饭', '讨论项目方案', '去健身', '交会议记录'],
        category: '任务',
      },
      {
        id: 'a-q5',
        prompt: '下午锻炼多久？',
        answer: '一小时',
        choices: ['半小时', '一小时', '两小时', '三小时'],
        category: '数字',
      },
    ],
  },
  {
    id: 'paper-b',
    level: 'medium',
    methods: ['chunking', 'association', 'story'],
    audioUrl: assetUrl('audio/papers/B/script.mp3'),
    title: '第 2 套 · 出差行程',
    passage:
      '下周三早上七点半，张敏要去机场赶八点五十的航班飞往杭州。她需要带上两份合同和一份改过的报价单，到杭州后先去滨江区的客户公司开会，晚上住在西湖附近的酒店，第二天上午再坐高铁返回。',
    chunks: [
      { label: '时间', text: '下周三早上七点半 / 八点五十航班' },
      { label: '人物', text: '张敏' },
      { label: '地点', text: '机场 → 杭州滨江区 → 西湖附近酒店' },
      { label: '任务', text: '赶航班 → 开会 → 次日高铁返回' },
      { label: '数字', text: '两份合同、一份报价单' },
    ],
    withInterference: true,
    interference: { prompt: '请心算：9 - 3 = ?', answer: 6 },
    questions: [
      {
        id: 'b-q1',
        prompt: '张敏几点出发去机场？',
        answer: '七点半',
        choices: ['六点', '七点半', '八点', '九点'],
        category: '时间',
      },
      {
        id: 'b-q2',
        prompt: '出差的人是谁？',
        answer: '张敏',
        choices: ['李华', '张敏', '王芳', '赵强'],
        category: '人物',
      },
      {
        id: 'b-q3',
        prompt: '客户公司在哪个区？',
        answer: '滨江区',
        choices: ['西湖区', '滨江区', '余杭区', '上城区'],
        category: '地点',
      },
      {
        id: 'b-q4',
        prompt: '到杭州后首先做什么？',
        answer: '开会',
        choices: ['逛街', '开会', '吃饭', '坐高铁返回'],
        category: '任务',
      },
      {
        id: 'b-q5',
        prompt: '需要带几份合同？',
        answer: '两份',
        choices: ['一份', '两份', '三份', '五份'],
        category: '数字',
      },
    ],
  },
  {
    id: 'paper-c',
    level: 'medium',
    methods: ['chunking', 'association', 'story'],
    audioUrl: assetUrl('audio/papers/C/script.mp3'),
    title: '第 3 套 · 家庭聚会',
    passage:
      '这个周日下午两点，妈妈让小陈去超市买三斤苹果和两瓶牛奶。买完后直接送到外婆家，晚上一家人在外婆家吃火锅，大约八点半结束回家。出门前妈妈还叮嘱他，顺路把上周借的雨伞还给邻居。',
    chunks: [
      { label: '时间', text: '周日下午两点 / 八点半回家' },
      { label: '人物', text: '妈妈、小陈、外婆' },
      { label: '地点', text: '超市 → 外婆家' },
      { label: '任务', text: '买东西 → 送到外婆家 → 吃火锅；顺路还伞' },
      { label: '数字', text: '三斤苹果、两瓶牛奶' },
    ],
    withInterference: true,
    interference: { prompt: '请心算：5 × 2 = ?', answer: 10 },
    questions: [
      {
        id: 'c-q1',
        prompt: '小陈几点去超市？',
        answer: '下午两点',
        choices: ['上午十点', '中午十二点', '下午两点', '晚上六点'],
        category: '时间',
      },
      {
        id: 'c-q2',
        prompt: '是谁让小陈去买东西的？',
        answer: '妈妈',
        choices: ['爸爸', '妈妈', '外婆', '姐姐'],
        category: '人物',
      },
      {
        id: 'c-q3',
        prompt: '东西要送到哪里？',
        answer: '外婆家',
        choices: ['学校', '公司', '外婆家', '邻居家'],
        category: '地点',
      },
      {
        id: 'c-q4',
        prompt: '买完东西后，小陈还要顺路做什么？',
        answer: '把雨伞还给邻居',
        choices: ['看电影', '吃火锅', '把雨伞还给邻居', '去散步'],
        category: '任务',
      },
      {
        id: 'c-q5',
        prompt: '要买几斤苹果？',
        answer: '三斤',
        choices: ['一斤', '两斤', '三斤', '五斤'],
        category: '数字',
      },
    ],
  },
];

/** All papers (core A/B/C + graded bank) */
export const PAPERS: Paper[] = [...CORE_PAPERS, ...BANK_PAPERS];

/** Formal 测听力 uses ONLY medium papers so scores stay comparable */
export const TEST_PAPERS: Paper[] = PAPERS.filter((p) => p.level === 'medium');

export const LEVEL_LABEL: Record<PaperLevel, string> = {
  easy: '初级',
  medium: '中级',
  hard: '高级',
};

export function papersByLevel(level: PaperLevel): Paper[] {
  return PAPERS.filter((p) => p.level === level);
}

export function getPaperById(id: string): Paper | undefined {
  return PAPERS.find((p) => p.id === id);
}

/** Pick a paper for practice: by id, else random within level (default all) */
export function pickPaper(preferId?: string, level?: PaperLevel): Paper {
  if (preferId) {
    const found = getPaperById(preferId);
    if (found) return found;
  }
  const pool = level ? papersByLevel(level) : PAPERS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Formal test paper by index — medium only */
export function pickPaperByIndex(index: number): Paper {
  return TEST_PAPERS[index % TEST_PAPERS.length];
}
