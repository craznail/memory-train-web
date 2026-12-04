import { Link } from 'react-router-dom';
import wrongBookIcon from '../../assets/icons/icon-entry-wrongbook.svg';
import { formatCount } from '../../lib/wrongBook';

/** 错题本 entry card, shared by Home and 能力报告. Always shown, even at 0. */
export function WrongBookEntry({ count, className = '' }: { count: number; className?: string }) {
  const n = formatCount(count);
  const label = count > 0 ? `错题本，${n} 题待复习` : '错题本，还没有错题';
  return (
    <Link to="/wrongbook" className={`card wb-entry press ${count > 0 ? '' : 'is-empty'} ${className}`.trim()} aria-label={label} data-testid="wrongbook-entry">
      <img src={wrongBookIcon} alt="" aria-hidden="true" width={44} height={44} />
      <span className="wb-entry-body">
        <span className="serif wb-entry-t">错题本</span>
        <span className="wb-entry-s">{count > 0 ? (<><b>{n}</b> 题待复习</>) : '还没有错题，继续保持'}</span>
      </span>
      <span className="wb-entry-chev" aria-hidden="true">
        <svg width="9" height="15" viewBox="0 0 7 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </Link>
  );
}
