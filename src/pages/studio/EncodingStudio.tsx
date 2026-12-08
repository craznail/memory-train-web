import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudioShell } from '../../components/StudioShell';
import {
  CODE_TABLE_0_9,
  CODE_TABLE_ADVANCED_PREVIEW,
  generateDigitStringDrill,
  type CodeEntry,
  type DigitStringDrill,
  type DrillMode,
} from '../../data/codeTable';
import { playPassage, stopPlayback } from '../../lib/audio';
import {
  applyCodeTableHints,
  loadCodeTableHints,
  resetCodeTableHints,
  saveCodeTableHints,
} from '../../lib/codeTablePrefs';
import { loadPlaybackRate } from '../../lib/playbackPrefs';
import { recordStudioDone } from '../../lib/records';

const SINGLE_CHECKIN_GOAL = 10;
const LISTEN_CHECKIN_GOAL = 3;

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildChoices(table: readonly CodeEntry[], correctOne: CodeEntry): CodeEntry[] {
  const others = shuffle(table.filter((p) => p.digit !== correctOne.digit)).slice(0, 3);
  return shuffle([...others, correctOne]);
}

interface RoundState {
  queue: CodeEntry[];
  qi: number;
  choices: CodeEntry[];
}

function createInitialRound(table: readonly CodeEntry[]): RoundState {
  const queue = shuffle(table);
  return { queue, qi: 0, choices: buildChoices(table, queue[0]) };
}

export function EncodingStudio() {
  const [customHints, setCustomHints] = useState<Record<string, string>>(() => loadCodeTableHints());
  const table = useMemo(() => applyCodeTableHints(CODE_TABLE_0_9, customHints), [customHints]);
  const [tableTab, setTableTab] = useState<'basic' | 'advanced'>('basic');
  const [editingDigit, setEditingDigit] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [mode, setMode] = useState<DrillMode>('digitToImage');
  const [showTable, setShowTable] = useState(false);
  const [round, setRound] = useState<RoundState>(() => createInitialRound(CODE_TABLE_0_9));
  const [correct, setCorrect] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);

  // Mode 3: 听数字串回忆
  const [digitLen, setDigitLen] = useState<4 | 5 | 6>(4);
  const [digitDrill, setDigitDrill] = useState<DigitStringDrill>(() =>
    generateDigitStringDrill(4, Math.random, table),
  );
  const [digitPlaying, setDigitPlaying] = useState(false);
  const [digitHeard, setDigitHeard] = useState(false);
  const [digitAudioFailed, setDigitAudioFailed] = useState(false);
  const [peekSec, setPeekSec] = useState(0);
  const [digitInput, setDigitInput] = useState('');
  const [digitResult, setDigitResult] = useState<'ok' | 'bad' | null>(null);
  const [listenDoneCount, setListenDoneCount] = useState(0);
  const [listenCorrectCount, setListenCorrectCount] = useState(0);

  // Daily check-in trigger (once per studio session)
  const [checkedIn, setCheckedIn] = useState(false);
  const checkedInRef = useRef(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPeekTimer = () => {
    if (peekTimerRef.current) {
      clearInterval(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      clearPeekTimer();
      stopPlayback();
    },
    [],
  );

  const triggerCheckInOnce = () => {
    if (checkedInRef.current) return;
    checkedInRef.current = true;
    recordStudioDone();
    setCheckedIn(true);
  };

  const current = round.queue[round.qi % round.queue.length];
  const { choices } = round;

  const prepareNewDigitDrill = (len: 4 | 5 | 6) => {
    stopPlayback();
    clearPeekTimer();
    setDigitPlaying(false);
    setDigitHeard(false);
    setDigitAudioFailed(false);
    setPeekSec(0);
    setDigitInput('');
    setDigitResult(null);
    setDigitDrill(generateDigitStringDrill(len, Math.random, table));
  };

  const switchMode = (nextMode: DrillMode) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    stopPlayback();
    clearPeekTimer();
    setMode(nextMode);
    if (nextMode === 'listenDigits') {
      prepareNewDigitDrill(digitLen);
    } else {
      setRound(createInitialRound(table));
      setCorrect(0);
      setAnswered(0);
      setPicked(null);
      setFlash(null);
    }
  };

  const onPick = (digit: string) => {
    if (flash) return;
    setPicked(digit);
    const ok = digit === current.digit;
    setFlash(ok ? 'ok' : 'bad');
    const nextAnswered = answered + 1;
    setAnswered(nextAnswered);
    if (ok) setCorrect((n) => n + 1);
    if (nextAnswered >= SINGLE_CHECKIN_GOAL) {
      triggerCheckInOnce();
    }
    timerRef.current = setTimeout(() => {
      setFlash(null);
      setPicked(null);
      setRound((prev) => {
        const nextQi = prev.qi + 1;
        const nextCurrent = prev.queue[nextQi % prev.queue.length];
        return {
          queue: prev.queue,
          qi: nextQi,
          choices: buildChoices(table, nextCurrent),
        };
      });
    }, 650);
  };

  const playDigitString = () => {
    if (digitPlaying) return;
    clearPeekTimer();
    setDigitAudioFailed(false);
    setPeekSec(0);
    setDigitPlaying(true);
    playPassage({
      text: digitDrill.spokenText,
      playbackRate: loadPlaybackRate(),
      onFallbackRequired: () => {
        setDigitPlaying(false);
        setDigitAudioFailed(true);
      },
      onEnd: () => {
        setDigitPlaying(false);
        setDigitHeard(true);
      },
    });
  };

  const startPeekDigits = () => {
    stopPlayback();
    clearPeekTimer();
    setDigitAudioFailed(false);
    setPeekSec(5);
    const endAt = Date.now() + 5000;
    peekTimerRef.current = setInterval(() => {
      const left = Math.ceil((endAt - Date.now()) / 1000);
      if (left <= 0) {
        clearPeekTimer();
        setPeekSec(0);
        setDigitHeard(true);
      } else {
        setPeekSec(left);
      }
    }, 200);
  };

  const submitDigitRecall = () => {
    if (digitResult) return;
    const cleaned = digitInput.replace(/\D/g, '');
    if (!cleaned) return;
    const ok = cleaned === digitDrill.digits;
    setDigitResult(ok ? 'ok' : 'bad');
    const nextDone = listenDoneCount + 1;
    setListenDoneCount(nextDone);
    if (ok) setListenCorrectCount((c) => c + 1);
    if (nextDone >= LISTEN_CHECKIN_GOAL) {
      triggerCheckInOnce();
    }
  };

  const startEditHint = (entry: CodeEntry) => {
    setEditingDigit(entry.digit);
    setEditDraft(entry.hint);
  };

  const saveEditHint = (digit: string) => {
    const next = { ...customHints };
    const trimmed = editDraft.trim();
    if (trimmed) next[digit] = trimmed;
    else delete next[digit];
    setCustomHints(saveCodeTableHints(next));
    setEditingDigit(null);
  };

  const onResetHints = () => {
    resetCodeTableHints();
    setCustomHints({});
    setEditingDigit(null);
  };

  const rate = answered ? Math.round((correct / answered) * 100) : 0;
  const hasCustomHints = Object.keys(customHints).length > 0;

  return (
    <StudioShell title="编码码表" step={2} total={3}>
      <div className="encoding-mode-tabs" role="tablist" aria-label="编码练习模式">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'digitToImage'}
          className={mode === 'digitToImage' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => switchMode('digitToImage')}
        >
          数字→意象
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'imageToDigit'}
          className={mode === 'imageToDigit' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => switchMode('imageToDigit')}
        >
          意象→数字
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'listenDigits'}
          className={mode === 'listenDigits' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => switchMode('listenDigits')}
          data-testid="encoding-listen-tab"
        >
          听数字串
        </button>
      </div>

      {checkedIn && (
        <div className="studio-checkin-banner" data-testid="studio-checkin-badge">
          ✓ 本轮编码练习已计入今日打卡
        </div>
      )}

      <button type="button" className="btn-secondary" onClick={() => setShowTable((v) => !v)}>
        {showTable ? '收起码表' : '翻表查阅 / 自定义口诀'}
      </button>

      {showTable && (
        <div className="card stack" data-testid="encoding-table-panel">
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className={tableTab === 'basic' ? 'btn-primary' : 'btn-secondary'}
              style={{ flex: 1, fontSize: 14, whiteSpace: 'nowrap' }}
              onClick={() => setTableTab('basic')}
            >
              基础 0–9
            </button>
            <button
              type="button"
              className={tableTab === 'advanced' ? 'btn-primary' : 'btn-secondary'}
              style={{ flex: 1, fontSize: 14, whiteSpace: 'nowrap' }}
              onClick={() => setTableTab('advanced')}
              data-testid="encoding-advanced-tab"
            >
              00–99 进阶
            </button>
          </div>

          {tableTab === 'basic' ? (
            <>
              <p className="muted" style={{ fontSize: 13 }}>
                点击任一格可修改你的专属记忆口诀，会自动保存在本机并纳入备份。
              </p>
              <div className="encoding-grid">
                {table.map((e) => (
                  <div key={e.digit} className="encoding-cell">
                    <div className="encoding-cell-top">
                      <span style={{ fontSize: 20 }}>{e.emoji}</span>
                      <span>
                        {e.digit} · {e.word}
                      </span>
                    </div>
                    {editingDigit === e.digit ? (
                      <div className="encoding-edit-row">
                        <input
                          value={editDraft}
                          maxLength={16}
                          aria-label={`数字 ${e.digit} 的口诀`}
                          onChange={(ev) => setEditDraft(ev.target.value)}
                          onBlur={() => saveEditHint(e.digit)}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') saveEditHint(e.digit);
                          }}
                          autoFocus
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="encoding-hint-btn"
                        onClick={() => startEditHint(e)}
                        title="点击修改记忆口诀"
                      >
                        {e.hint}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {hasCustomHints && (
                <button
                  type="button"
                  className="backup-reset-link"
                  onClick={onResetHints}
                  data-testid="encoding-reset-hints"
                >
                  恢复默认口诀
                </button>
              )}
            </>
          ) : (
            <>
              <p className="muted" style={{ fontSize: 13 }}>
                两位数码表用谐音与象形一次记住两位数字，适合记日期、房号与长串电话。
              </p>
              <div className="encoding-grid">
                {CODE_TABLE_ADVANCED_PREVIEW.map((e) => (
                  <div key={e.digit} className="encoding-cell">
                    <div className="encoding-cell-top">
                      <span style={{ fontSize: 20 }}>{e.emoji}</span>
                      <span>
                        {e.digit} · {e.word}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {e.hint}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'listenDigits' ? (
        <div className="card stack" style={{ textAlign: 'center' }} data-testid="encoding-listen-card">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">场景：{digitDrill.scenario}</span>
            <div className="encoding-len-chips">
              {([4, 5, 6] as const).map((len) => (
                <button
                  key={len}
                  type="button"
                  className={digitLen === len ? 'paper-chip is-active' : 'paper-chip'}
                  onClick={() => {
                    setDigitLen(len);
                    prepareNewDigitDrill(len);
                  }}
                >
                  {len} 位
                </button>
              ))}
            </div>
          </div>

          <p className="muted">
            听一遍{digitDrill.scenario}，边听边把每位数字转成码表意象串成小故事，再输入回忆。
          </p>

          {peekSec > 0 ? (
            <div className="encoding-peek-box" data-testid="encoding-peek-box">
              <div className="muted">限时默看（剩余 {peekSec} 秒）</div>
              <div className="encoding-peek-digits">{digitDrill.digits.split('').join(' ')}</div>
            </div>
          ) : (
            <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                disabled={digitPlaying}
                onClick={playDigitString}
                data-testid="encoding-play-digits"
              >
                {digitPlaying ? '正在朗读…' : digitHeard ? '再听一遍' : `播报 ${digitLen} 位数字串`}
              </button>
              {digitAudioFailed && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={startPeekDigits}
                  data-testid="encoding-peek-btn"
                >
                  语音受限 · 限时默看 5 秒
                </button>
              )}
            </div>
          )}

          <input
            className="input-field"
            inputMode="numeric"
            maxLength={digitLen}
            value={digitInput}
            disabled={digitResult !== null}
            placeholder={`输入听到的 ${digitLen} 位数字`}
            aria-label={`输入听到的 ${digitLen} 位数字`}
            onChange={(e) => setDigitInput(e.target.value.replace(/\D/g, ''))}
            data-testid="encoding-digit-input"
          />

          {!digitResult ? (
            <button
              type="button"
              className="btn-primary"
              disabled={digitInput.length < digitLen}
              onClick={submitDigitRecall}
              data-testid="encoding-digit-submit"
            >
              核对数字串
            </button>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              <div
                style={{
                  fontWeight: 800,
                  color: digitResult === 'ok' ? 'var(--color-success)' : 'var(--color-error)',
                }}
                data-testid="encoding-digit-feedback"
              >
                {digitResult === 'ok'
                  ? `全对！${digitDrill.scenario}就是 ${digitDrill.digits}`
                  : `参考答案：${digitDrill.digits}（你填了 ${digitInput}）`}
              </div>
              <div className="encoding-chain-box">
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
                  推荐意象串接：
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {digitDrill.chain.map((entry, idx) => (
                    <span key={`${entry.digit}-${idx}`} className="encoding-chain-chip">
                      {entry.digit} {entry.emoji}
                      {entry.word}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => prepareNewDigitDrill(digitLen)}
                data-testid="encoding-next-digits"
              >
                下一串数字
              </button>
            </div>
          )}

          <div className="muted" style={{ fontSize: 13 }}>
            已完成 {listenDoneCount} 串（全对 {listenCorrectCount} 串）
            {!checkedIn &&
              ` · 再完成 ${Math.max(0, LISTEN_CHECKIN_GOAL - listenDoneCount)} 串计入今日打卡`}
          </div>
        </div>
      ) : (
        <div className="card stack" style={{ textAlign: 'center' }}>
          <div className="muted">本轮练习</div>
          <div style={{ fontSize: 48, fontWeight: 800, lineHeight: 1.2 }}>
            {mode === 'digitToImage' ? current.digit : current.emoji + ' ' + current.word}
          </div>
          <p className="muted">
            {mode === 'digitToImage' ? '选对应意象' : '选对应数字'}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {choices.map((c) => {
              const label = mode === 'digitToImage' ? c.emoji + ' ' + c.word : c.digit;
              const active = picked === c.digit;
              return (
                <button
                  key={c.digit + label}
                  type="button"
                  className={active ? 'btn-primary' : 'btn-secondary'}
                  style={{
                    minHeight: 56,
                    outline:
                      flash && active
                        ? flash === 'ok'
                          ? '2px solid var(--color-success)'
                          : '2px solid var(--color-error)'
                        : undefined,
                  }}
                  onClick={() => onPick(c.digit)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="muted">
            通关条：正确率 {answered ? rate + '%' : '—'}（{correct}/{answered}）
            {!checkedIn &&
              ` · 满 ${SINGLE_CHECKIN_GOAL} 题计入今日打卡`}
          </div>
        </div>
      )}

      <Link to="/studio/association" className="btn-primary">
        下一刀：生图联想
      </Link>
      <Link to="/methods" className="btn-secondary">
        回方法列表
      </Link>
    </StudioShell>
  );
}
