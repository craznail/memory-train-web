import type { ScoreBreakdown } from '../types';
import type { DailyProgress } from './dailyTraining';
import { isEmptyRecords, type RecordsState } from './records';

export const ONBOARDING_DISMISSED_KEY = 'mt-onboarding-dismissed';

export interface OnboardingStep {
  num: number;
  title: string;
  desc: string;
  to: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  { num: 1, title: '先测初始水平', desc: '完成 1 次测听力，摸清强弱项', to: '/test' },
  { num: 2, title: '学 1 个记忆法', desc: '先从「分段记忆法」抓关键词', to: '/teach/chunking' },
  { num: 3, title: '跟练今日 3 轮', desc: '每天短时复听，稳步提升', to: '/daily' },
];

type ReadableStorage = Pick<Storage, 'getItem'>;

export function isOnboardingDismissed(
  storage: ReadableStorage | undefined = globalThis.localStorage,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(ONBOARDING_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissOnboarding(): void {
  try {
    localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * Pure read-only check: show the first-day 3-step onboarding card only when
 * the user has zero formal tests, no today's daily plan, no activity records,
 * no wrong-book items, and hasn't dismissed it.
 */
export function shouldShowOnboarding(params: {
  history: readonly ScoreBreakdown[];
  dailyProgress: DailyProgress;
  records: RecordsState;
  wrongCount: number;
  dismissed: boolean;
}): boolean {
  if (params.dismissed) return false;
  if (params.history.length > 0) return false;
  if (params.dailyProgress.hasPlan || params.dailyProgress.done > 0) return false;
  if (params.wrongCount > 0) return false;
  return isEmptyRecords(params.records, params.history);
}
