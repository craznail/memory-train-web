import { useState } from 'react';
import type { Question } from '../types';
import { useSessionShortcuts } from '../hooks/useSessionShortcuts';
import correct1x from '../assets/illustrations/elephant-correct@1x.webp';
import correct2x from '../assets/illustrations/elephant-correct@2x.webp';
import wrong1x from '../assets/illustrations/elephant-wrong@1x.webp';
import wrong2x from '../assets/illustrations/elephant-wrong@2x.webp';

interface Props {
  question: Question;
  index: number;
  total: number;
  value: string;
  onChange: (v: string) => void;
  onNext: (overrideValue?: string) => void;
  showFeedback?: boolean;
  isCorrect?: boolean;
  feedbackSub?: string | null;
  /** REQ-14: hide multiple-choice options initially to encourage active free recall. */
  activeRecall?: boolean;
}

type RecallViewMode = 'recall' | 'choices' | 'self-check';

export function QuestionCard({
  question,
  index,
  total,
  value,
  onChange,
  onNext,
  showFeedback,
  isCorrect,
  feedbackSub,
  activeRecall = false,
}: Props) {
  const [recallState, setRecallState] = useState<{ qid: string; mode: RecallViewMode }>({
    qid: question.id,
    mode: 'recall',
  });
  const recallMode: RecallViewMode =
    recallState.qid === question.id ? recallState.mode : 'recall';

  const setMode = (mode: RecallViewMode) => {
    setRecallState({ qid: question.id, mode });
  };

  const useRecallFlow = Boolean(activeRecall && question.choices && !showFeedback);
  const showChoices = Boolean(
    question.choices && (!useRecallFlow || recallMode === 'choices'),
  );

  const onRevealChoices = () => {
    if (question.choices && value && !question.choices.includes(value)) {
      onChange('');
    }
    setMode('choices');
  };

  const onSelfGrade = (remembered: boolean) => {
    const graded = remembered ? question.answer : '（自评未记住）';
    onChange(graded);
    onNext(graded);
  };

  useSessionShortcuts({
    enabled: Boolean(activeRecall && showChoices && !showFeedback && question.choices),
    choices: question.choices,
    onSelectChoice: onChange,
  });

  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted">
          第 {index + 1} / {total} 题
        </span>
        <span className="muted">{question.category}</span>
      </div>
      <div style={{ fontWeight: 700, fontSize: 17 }}>{question.prompt}</div>

      {useRecallFlow && recallMode === 'recall' ? (
        <div className="stack active-recall-box" style={{ gap: 10 }} data-testid="active-recall-box">
          <div className="active-recall-hint">
            主动回忆模式已开启：先不看选项，凭记忆回想关键信息
          </div>
          <input
            className="input-field"
            value={value}
            placeholder="输入你记到的关键词（或点击下方展开选项核对）"
            aria-label={question.prompt}
            data-testid="active-recall-input"
            onChange={(e) => onChange(e.target.value)}
          />
          <div className="active-recall-actions">
            <button
              type="button"
              className="btn-secondary active-recall-btn"
              data-testid="active-recall-reveal"
              onClick={onRevealChoices}
            >
              我想好了，展开选项核对
            </button>
            <button
              type="button"
              className="active-recall-link"
              data-testid="active-recall-selfcheck"
              onClick={() => setMode('self-check')}
            >
              直接看答案自评
            </button>
          </div>
        </div>
      ) : useRecallFlow && recallMode === 'self-check' ? (
        <div className="stack active-recall-self" style={{ gap: 10 }} data-testid="active-recall-self">
          <div className="active-recall-ans">
            <span className="muted">参考答案</span>
            <strong>{question.answer}</strong>
          </div>
          <div className="btn-pair">
            <button
              type="button"
              className="btn-primary"
              data-testid="self-grade-yes"
              onClick={() => onSelfGrade(true)}
            >
              我记住了
            </button>
            <button
              type="button"
              className="btn-secondary"
              data-testid="self-grade-no"
              onClick={() => onSelfGrade(false)}
            >
              没记住
            </button>
          </div>
          <button
            type="button"
            className="active-recall-link"
            onClick={onRevealChoices}
          >
            改为展开四个选项作答
          </button>
        </div>
      ) : showChoices && question.choices ? (
        <div className="stack" style={{ gap: 8 }}>
          {question.choices.map((c, i) => {
            let cls = 'option-btn';
            if (value === c) cls += ' selected';
            if (showFeedback) {
              if (c === question.answer) cls += ' correct';
              else if (value === c && !isCorrect) cls += ' wrong';
            }
            return (
              <button
                key={c}
                type="button"
                className={cls}
                disabled={showFeedback}
                onClick={() => onChange(c)}
              >
                <span className="letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
                <span>{c}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <input
          className="input-field"
          value={value}
          disabled={showFeedback}
          placeholder="输入你的回答"
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {showFeedback && (
        <div
          className={`feedback ${isCorrect ? 'feedback--ok success-text' : 'feedback--bad error-text'}`}
          role="status"
        >
          <img
            src={isCorrect ? correct1x : wrong1x}
            srcSet={isCorrect ? `${correct1x} 1x, ${correct2x} 2x` : `${wrong1x} 1x, ${wrong2x} 2x`}
            width={64}
            height={64}
            alt=""
            aria-hidden="true"
          />
          <span className="feedback-text">
            {isCorrect ? '回答正确' : `不正确，参考答案：${question.answer}`}
            {feedbackSub && <span className="feedback-sub">{feedbackSub}</span>}
          </span>
        </div>
      )}

      {!(useRecallFlow && recallMode === 'self-check') && (
        <button
          type="button"
          className="btn-primary"
          disabled={!value.trim() && !showFeedback}
          onClick={() => onNext()}
        >
          {showFeedback
            ? index >= total - 1
              ? '完成本轮'
              : '下一题'
            : useRecallFlow && recallMode === 'recall'
              ? '提交回忆答案'
              : index >= total - 1
                ? '完成本轮'
                : '下一题'}
        </button>
      )}
    </div>
  );
}
