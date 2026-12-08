import type { MethodId } from '../data/methods';
import type { WeakCategory } from '../types';

export interface WeaknessPrescription {
  category: WeakCategory;
  methodId: MethodId;
  methodTitle: string;
  studioTo?: string;
  studioLabel?: string;
  tip: string;
}

const PRESCRIPTIONS: Record<WeakCategory, WeaknessPrescription> = {
  时间: {
    category: '时间',
    methodId: 'chunking',
    methodTitle: '信息分组',
    tip: '听的时候把时间点单独归到「时间格」，避免和数量混掉',
  },
  人物: {
    category: '人物',
    methodId: 'association',
    methodTitle: '联想记忆',
    studioTo: '/studio/association',
    studioLabel: '生图联想',
    tip: '把人名和夸张的外形或动作画面强行挂钩',
  },
  地点: {
    category: '地点',
    methodId: 'palace',
    methodTitle: '记忆宫殿',
    studioTo: '/studio/palace',
    studioLabel: '宫殿工作台',
    tip: '沿着熟悉的空间路线依次安放地点线索',
  },
  任务: {
    category: '任务',
    methodId: 'story',
    methodTitle: '故事串联',
    tip: '把要做的事按先后顺序编成一句话小故事',
  },
  数字: {
    category: '数字',
    methodId: 'encoding',
    methodTitle: '信息编码',
    studioTo: '/studio/encoding',
    studioLabel: '编码码表',
    tip: '先把数字转成固定图像代码，回忆时再还原',
  },
};

export function prescriptionFor(category: WeakCategory): WeaknessPrescription {
  return PRESCRIPTIONS[category];
}
