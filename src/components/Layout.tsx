import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { registerExitGuard } from '../lib/exitGuard';

interface Props {
  title?: string;
  showBack?: boolean;
  /** Hide the default back link + title (page renders its own header, e.g. StudioShell) */
  bare?: boolean;
  /** When true, clicking 首页 or pressing Android back shows an inline exit confirmation bar. */
  confirmExit?: boolean;
  exitMessage?: string;
  children: ReactNode;
}

export function Layout({
  title,
  showBack = true,
  bare = false,
  confirmExit = false,
  exitMessage = '当前训练尚未完成，离开后本轮进度不会保存',
  children,
}: Props) {
  const navigate = useNavigate();
  const [exitPromptOpen, setExitPromptOpen] = useState(false);

  useEffect(() => {
    if (!confirmExit) return;
    return registerExitGuard(() => {
      setExitPromptOpen(true);
      return true;
    });
  }, [confirmExit]);

  const showExitBanner = confirmExit && exitPromptOpen;

  return (
    <div className="app-shell">
      {!bare && (
        <header className="app-header">
          {showBack ? (
            confirmExit ? (
              <button
                type="button"
                className="back-link back-link-btn"
                data-testid="guarded-back-btn"
                onClick={() => setExitPromptOpen(true)}
              >
                <svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true">
                  <path
                    d="M6 1L1 6l5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                首页
              </button>
            ) : (
              <Link to="/" className="back-link">
                <svg width="8" height="14" viewBox="0 0 7 12" aria-hidden="true">
                  <path
                    d="M6 1L1 6l5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                首页
              </Link>
            )
          ) : (
            <span className="brand">听力记忆训练</span>
          )}
          {title && <h1 className="page-title">{title}</h1>}
        </header>
      )}

      {showExitBanner && (
        <div
          className="card exit-guard enter"
          role="alertdialog"
          aria-label="确认离开"
          data-testid="exit-guard"
        >
          <p className="exit-guard-msg">{exitMessage}</p>
          <div className="btn-pair">
            <button
              type="button"
              className="btn-primary"
              onClick={() => setExitPromptOpen(false)}
            >
              继续留下
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate('/')}
            >
              确认离开
            </button>
          </div>
        </div>
      )}

      <main className="stack" style={{ flex: 1 }}>
        {children}
      </main>
      <style>{`
        .app-header {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 0 calc(var(--text-x) - var(--page-x));
        }
        .back-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-height: 32px;
          font-size: 15px;
          color: var(--color-primary-text);
          font-weight: 700;
          width: fit-content;
        }
        .back-link-btn {
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
        }
        .brand {
          font-size: var(--font-aux);
          color: var(--color-text-secondary);
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
