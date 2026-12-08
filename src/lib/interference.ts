import type { InterferenceKind, InterferenceTask } from '../types';

/** 「请心算：4 + 7 = ?」 → 「4 + 7 = ?」 */
export function equationOf(prompt: string): string {
  return prompt.replace(/^[^：:]*[：:]\s*/, '').trim();
}

export function interferenceKindOf(task?: Pick<InterferenceTask, 'kind' | 'choices' | 'prompt'>): InterferenceKind {
  if (task?.kind) return task.kind;
  if (task?.choices && task.choices.length > 0) return 'parity';
  if (task?.prompt.includes('倒序')) return 'reverse';
  return 'math';
}

export function interferenceMeta(task?: Pick<InterferenceTask, 'kind' | 'choices' | 'prompt'>): {
  kind: InterferenceKind;
  pillLabel: string;
  hint: string;
  placeholder: string;
} {
  const kind = interferenceKindOf(task);
  if (kind === 'reverse') {
    return {
      kind,
      pillLabel: '小插曲 · 倒序输入',
      hint: '把下面数字从右到左倒序输入',
      placeholder: '倒序输入数字',
    };
  }
  if (kind === 'parity') {
    return {
      kind,
      pillLabel: '小插曲 · 奇偶速判',
      hint: '快速选出正确答案',
      placeholder: '选择答案',
    };
  }
  return {
    kind,
    pillLabel: '小插曲',
    hint: '',
    placeholder: '输入答案',
  };
}

export function isInterferenceCorrect(
  task: Pick<InterferenceTask, 'answer'> | undefined,
  rawInput: string,
): boolean {
  if (!task) return false;
  const cleaned = rawInput.replace(/\s+/g, '');
  if (!cleaned) return false;
  if (typeof task.answer === 'number') {
    const num = Number(cleaned);
    return Number.isFinite(num) && num === task.answer;
  }
  return cleaned === task.answer.replace(/\s+/g, '');
}

/** Standard anti-interference time limit in seconds (kids gets 15s, others 10s). */
export function interferenceTimeLimitSec(audience: string = 'general'): number {
  return audience === 'kids' ? 15 : 10;
}

