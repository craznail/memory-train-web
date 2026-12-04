import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import recordsIcon from '../../assets/icons/icon-entry-records.svg';
import { REVIEW_CHECKIN_MIN, type EntryState } from '../../lib/records';

/** One line each, the entry card shows at most 3. Plain text version is used for aria-label. */
function copy(e: EntryState): { lines: ReactNode[]; plain: string; multi: boolean } {
  const bold = (n: number | string) => <b>{n}</b>;
  const ASK = '练完 1 套练听力或完成今日训练（3 轮）、';
  const ASK2 = `测 1 次听力，或错题本复听满 ${REVIEW_CHECKIN_MIN} 题`;
  switch (e.kind) {
    case 'done':
      return { multi: false, lines: [<>连续打卡 {bold(e.streak)} 天 · 今天已打卡</>], plain: `连续打卡 ${e.streak} 天，今天已打卡` };
    case 'todo':
      return {
        multi: true,
        lines: [<>已连续 {bold(e.streak)} 天 · 今天还没打卡</>, ASK, `${ASK2}就接上`],
        plain: `已连续 ${e.streak} 天，今天还没打卡。${ASK}${ASK2}就接上`,
      };
    case 'progress':
      return {
        multi: true,
        lines: [<>已连续 {bold(e.streak)} 天 · 错题本已复听 {bold(`${e.review}/${REVIEW_CHECKIN_MIN}`)} 题</>, `再复听 ${REVIEW_CHECKIN_MIN - e.review} 题，或练完 1 套、测 1 次就接上`],
        plain: `已连续 ${e.streak} 天，错题本已复听 ${e.review}/${REVIEW_CHECKIN_MIN} 题。再复听 ${REVIEW_CHECKIN_MIN - e.review} 题，或练完 1 套、测 1 次就接上`,
      };
    case 'zero-progress':
      return {
        multi: true,
        lines: [<>今天错题本已复听 {bold(`${e.review}/${REVIEW_CHECKIN_MIN}`)} 题</>, `再复听 ${REVIEW_CHECKIN_MIN - e.review} 题，或练完 1 套、测 1 次就开始`],
        plain: `今天错题本已复听 ${e.review}/${REVIEW_CHECKIN_MIN} 题。再复听 ${REVIEW_CHECKIN_MIN - e.review} 题，或练完 1 套、测 1 次就开始`,
      };
    case 'zero':
      return { multi: true, lines: [`今天${ASK}`, `${ASK2}就开始`], plain: `今天${ASK}${ASK2}就开始` };
    case 'empty':
      return { multi: true, lines: ['还没有记录。', ASK, `${ASK2}就开始`], plain: `还没有记录。${ASK}${ASK2}就开始` };
  }
}

/** 学习记录 entry card (能力报告, below 错题本). Always shown. */
export function RecordsEntry({ state }: { state: EntryState }) {
  const c = copy(state);
  return (
    <Link
      to="/records"
      className={`card wb-entry press${c.multi ? ' is-multi' : ''}${state.kind === 'empty' ? ' is-empty' : ''}`}
      aria-label={`学习记录，${c.plain}`}
      data-testid="records-entry"
      data-state={state.kind}
    >
      <img src={recordsIcon} alt="" aria-hidden="true" width={44} height={44} />
      <span className="wb-entry-body">
        <span className="serif wb-entry-t">学习记录</span>
        <span className="wb-entry-s">
          {c.lines.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {l}
            </span>
          ))}
        </span>
      </span>
      <span className="wb-entry-chev" aria-hidden="true">
        <svg width="9" height="15" viewBox="0 0 7 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </Link>
  );
}
