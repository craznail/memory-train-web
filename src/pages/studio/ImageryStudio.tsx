import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudioShell } from '../../components/StudioShell';
import {
  IMAGERY_ROUNDS,
  scoreImageryText,
  shuffledRoundOptions,
  type ImageryRound,
  type ImageryScore,
} from '../../data/imageryGym';
import { recordStudioDone } from '../../lib/records';

const PASS_NEED = 3;

type Phase = 'cover' | 'play' | 'done';

function shuffleRounds(items: readonly ImageryRound[]): ImageryRound[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function ImageryStudio() {
  const [rounds, setRounds] = useState<ImageryRound[]>(() => shuffleRounds(IMAGERY_ROUNDS));
  const [phase, setPhase] = useState<Phase>('cover');
  const [idx, setIdx] = useState(0);
  const [streak, setStreak] = useState(0);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<ImageryScore | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const round = rounds[idx % rounds.length];
  const optionView = useMemo(() => shuffledRoundOptions(round), [round]);

  const submit = () => {
    let fb: ImageryScore;
    if (picked !== null) {
      const content = optionView.options[picked];
      if (picked === optionView.bestIndex) {
        fb = {
          concrete: true,
          exaggerated: true,
          action: true,
          hasPairWords: true,
          pass: true,
          tip: '过关！这个画面既夸张又具体，大脑一眼就记住。',
        };
      } else {
        const base = scoreImageryText(content, { left: round.left, right: round.right });
        fb = {
          ...base,
          exaggerated: false,
          pass: false,
          tip: '这个描述偏平淡，试试更有夸张冲击力、带具体动作的画面！',
        };
      }
    } else {
      fb = scoreImageryText(text, { left: round.left, right: round.right });
    }

    setFeedback(fb);
    if (fb.pass) {
      const next = streak + 1;
      setStreak(next);
      if (next >= PASS_NEED) {
        recordStudioDone();
        timerRef.current = setTimeout(() => setPhase('done'), 600);
      }
    } else {
      setStreak(0);
    }
  };

  const nextRound = () => {
    setIdx((i) => i + 1);
    setText('');
    setPicked(null);
    setFeedback(null);
  };

  const restart = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setRounds(shuffleRounds(IMAGERY_ROUNDS));
    setIdx(0);
    setStreak(0);
    setText('');
    setPicked(null);
    setFeedback(null);
    setPhase('play');
  };

  if (phase === 'cover') {
    return (
      <StudioShell title="成像健身房" step={1} total={3}>
        <div className="card stack" style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 40 }}>🏋️</div>
          <div className="page-title" style={{ fontSize: 22 }}>今日关卡：两词挂钩</div>
          <p className="muted">
            内置 {IMAGERY_ROUNDS.length} 组生活词对，把两个词逼出夸张画面。连续 {PASS_NEED} 题达标过关并计入今日打卡。
          </p>
          <button type="button" className="btn-primary" onClick={() => setPhase('play')}>
            开始热身
          </button>
        </div>
      </StudioShell>
    );
  }

  if (phase === 'done') {
    return (
      <StudioShell title="成像健身房" step={3} total={3}>
        <div className="card stack" style={{ textAlign: 'center', padding: 24 }}>
          <div className="studio-done-row">
            <span className="studio-done-pill">成像热身完成</span>
            <span className="studio-checkin-badge" data-testid="studio-checkin-badge">
              ✓ 已计入今日打卡
            </span>
          </div>
          <p className="muted">脑中会出画面了，再去编码码表或联想工作室会更顺。</p>
          <Link to="/studio/encoding" className="btn-primary">
            下一刀：编码码表
          </Link>
          <button type="button" className="btn-secondary" onClick={restart}>
            换新词组再练一轮
          </button>
          <Link to="/methods" className="btn-secondary">
            回方法列表
          </Link>
        </div>
      </StudioShell>
    );
  }

  return (
    <StudioShell title="成像健身房" step={2} total={3}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <span className="muted">连胜 {streak}/{PASS_NEED}</span>
        <span className="muted">第 {(idx % rounds.length) + 1}/{rounds.length} 组词</span>
      </div>
      <div className="row" style={{ gap: 10 }}>
        <div className="card" style={{ flex: 1, textAlign: 'center', fontWeight: 800, fontSize: 20 }}>
          {round.left}
        </div>
        <div className="card" style={{ flex: 1, textAlign: 'center', fontWeight: 800, fontSize: 20 }}>
          {round.right}
        </div>
      </div>
      <div className="card stack">
        <div style={{ fontWeight: 700 }}>造画面</div>
        <p className="muted">选一个最夸张的画面（选项顺序已打乱），或自己写一句</p>
        {optionView.options.map((opt, i) => (
          <button
            key={opt}
            type="button"
            className={picked === i ? 'btn-primary' : 'btn-secondary'}
            style={{ textAlign: 'left' }}
            onClick={() => {
              setPicked(i);
              setText('');
              setFeedback(null);
            }}
          >
            {opt}
          </button>
        ))}
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPicked(null);
            setFeedback(null);
          }}
          placeholder={`或自己写：把「${round.left}」和「${round.right}」放进同一个夸张动作里`}
          rows={3}
          className="studio-input"
          style={{
            width: '100%',
            borderRadius: 12,
            padding: 12,
            fontSize: 16,
            fontFamily: 'inherit',
          }}
        />
        {!feedback && (
          <button
            type="button"
            className="btn-primary"
            disabled={picked === null && text.trim().length < 4}
            onClick={submit}
          >
            提交画面
          </button>
        )}
        {feedback && (
          <>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className={feedback.hasPairWords ? 'success-text' : 'error-text'}>
                {feedback.hasPairWords ? '✓ 含两词' : '× 缺词'}
              </span>
              <span className={feedback.concrete ? 'success-text' : 'error-text'}>
                {feedback.concrete ? '✓ 具体' : '× 再具体点'}
              </span>
              <span className={feedback.exaggerated ? 'success-text' : 'error-text'}>
                {feedback.exaggerated ? '✓ 夸张' : '× 再夸张'}
              </span>
              <span className={feedback.action ? 'success-text' : 'error-text'}>
                {feedback.action ? '✓ 有动作' : '× 加点动作'}
              </span>
            </div>
            <p
              style={{
                fontWeight: 700,
                color: feedback.pass ? 'var(--color-success)' : 'var(--color-error)',
              }}
              data-testid="imagery-feedback-tip"
            >
              {feedback.tip}
            </p>
            <button type="button" className="btn-primary" onClick={nextRound}>
              下一组词
            </button>
          </>
        )}
      </div>
    </StudioShell>
  );
}
