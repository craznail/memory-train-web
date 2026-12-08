export type AudiencePack = 'general' | 'kids' | 'student' | 'adult';

export interface AudienceMeta {
  id: AudiencePack;
  label: string;
  badge: string;
  ageHint: string;
  description: string;
  sampleTopics: string;
}

export const AUDIENCE_PACK_KEY = 'mt-audience-pack';
export const DEFAULT_AUDIENCE_PACK: AudiencePack = 'general';

export const AUDIENCE_PACKS: readonly AudienceMeta[] = [
  {
    id: 'general',
    label: '默认综合',
    badge: '综合',
    ageHint: '全年龄',
    description: '原版 18 套综合题库（含预录语音），覆盖校园、家庭与日常出行',
    sampleTopics: '周末安排 · 借书 · 春游通知 · 科技馆',
  },
  {
    id: 'kids',
    label: '幼小启蒙',
    badge: '幼小 4~7岁',
    ageHint: '4~7 岁',
    description: '幼儿园、动物园、玩具绘本与点心生活场景，语境童趣直观，零职场生僻词',
    sampleTopics: '喂小兔 · 公园滑滑梯 · 采草莓 · 绘本故事会',
  },
  {
    id: 'student',
    label: '校园成长',
    badge: '青少年 8~17岁',
    ageHint: '8~17 岁',
    description: '课堂任务、社团排练、实验分组与研学通知，贴近中小学真实听记需求',
    sampleTopics: '实验课分组 · 篮球选拔 · 社团海报 · 研学集合',
  },
  {
    id: 'adult',
    label: '职场生活',
    badge: '成年人',
    ageHint: '18 岁以上',
    description: '会议纪要、客户对接、差旅航班与家庭事务，内容实用紧凑不幼稚',
    sampleTopics: '客户回访 · 项目评审 · 差旅合同 · 季度对账',
  },
];

export function isValidAudiencePack(v: unknown): v is AudiencePack {
  return v === 'general' || v === 'kids' || v === 'student' || v === 'adult';
}

export function getAudienceMeta(pack: AudiencePack): AudienceMeta {
  return AUDIENCE_PACKS.find((p) => p.id === pack) ?? AUDIENCE_PACKS[0];
}

export function loadAudiencePack(): AudiencePack {
  try {
    const raw = localStorage.getItem(AUDIENCE_PACK_KEY);
    if (isValidAudiencePack(raw)) return raw;
  } catch {
    /* ignore */
  }
  return DEFAULT_AUDIENCE_PACK;
}

export function saveAudiencePack(pack: AudiencePack): void {
  try {
    localStorage.setItem(AUDIENCE_PACK_KEY, pack);
  } catch {
    /* ignore */
  }
}
