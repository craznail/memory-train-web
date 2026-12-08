import type { ResolvedWrongItem } from '../lib/wrongBook';

export interface AssocDemo {
  id: string;
  title: string;
  points: string[];
  hook: string;
  /** Prefab illustration via deterministic placeholder */
  imageSeed: string;
}

export const ASSOC_DEMOS: AssocDemo[] = [
  {
    id: 'd1',
    title: '周末约见',
    points: ['小李', '图书馆门口', '上午九点'],
    hook: '小李把图书馆顶在头上当帽子，九点的闹钟当帽徽滴答响',
    imageSeed: 'library-alarm-hero',
  },
  {
    id: 'd2',
    title: '出差签约',
    points: ['张敏', '两份合同', '杭州'],
    hook: '张敏骑着两份卷成筒的合同当滑板，冲进杭州的西湖水花里',
    imageSeed: 'contract-skate-lake',
  },
  {
    id: 'd3',
    title: '科学实验',
    points: ['周四下午', '三楼实验室', '显微镜'],
    hook: '周四的日历纸折成大纸船，载着发光显微镜冲进三楼实验室',
    imageSeed: 'lab-microscope-boat',
  },
  {
    id: 'd4',
    title: '家庭采购',
    points: ['菜市场', '六斤番茄', '红布袋'],
    hook: '六颗篮球大小的番茄排着队跳进红布袋，在菜市场蹦蹦跳跳',
    imageSeed: 'tomato-bag-market',
  },
  {
    id: 'd5',
    title: '机场登机',
    points: ['12 号登机口', '八点四十', '护照'],
    hook: '会飞的护照扇着翅膀，拉着八点四十的时钟钻进 12 号巨型登机门',
    imageSeed: 'passport-gate-clock',
  },
  {
    id: 'd6',
    title: '医院复诊',
    points: ['陈医生', '二楼内科', '空腹体检'],
    hook: '陈医生站在二楼内科门口，举着咕噜叫的透明大肚子提醒先空腹',
    imageSeed: 'doctor-clinic-checkup',
  },
];

/** Build a custom practice prompt from up to 3 recent wrong-book items. */
export function assocDemoFromWrongBook(entries: readonly ResolvedWrongItem[]): AssocDemo | null {
  if (entries.length === 0) return null;
  const top = entries.slice(0, 3);
  const points = top.map((e) => `${e.question.category}：${e.question.answer}`);
  return {
    id: `wrongbook-${top.map((e) => e.item.questionId).join('-')}`,
    title: '来自我的错题本',
    points,
    hook: `试着把「${points.join('」「')}」串进同一个夸张搞笑的画面里！`,
    imageSeed: `wb-${top[0].item.questionId}`,
  };
}

/** Deterministic colorful SVG placeholder (no API key required). */
export function prefabImageUrl(seed: string, caption: string = seed): string {
  const safeCaption = caption.replace(/[<>&'"]/g, '');
  const captionNode = safeCaption
    ? `<text x="50%" y="58%" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-size="16" font-family="sans-serif">${safeCaption}</text>`
    : '';
  const hue = Math.abs([...seed].reduce((a, c) => a + c.charCodeAt(0), 0)) % 360;
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="hsl(${hue},70%,55%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},65%,40%)"/>
      </linearGradient></defs>
      <rect width="640" height="640" fill="url(#g)"/>
      <text x="50%" y="48%" text-anchor="middle" fill="white" font-size="28" font-family="sans-serif">联想画面</text>
      ${captionNode}
    </svg>`,
  )}`;
}
