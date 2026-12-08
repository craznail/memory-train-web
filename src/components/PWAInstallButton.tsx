import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  /** 'section' renders a full settings card; 'inline' renders a compact prompt only when actionable. */
  variant?: 'section' | 'inline';
}

export function PWAInstallButton({ variant = 'inline' }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (variant === 'inline') {
    if (isInstalled) return null;
    if (isInstallable) {
      return (
        <button
          type="button"
          className="pwa-install-inline press"
          onClick={() => void install()}
          data-testid="pwa-install-btn"
        >
          安装到主屏幕（支持离线练习）
        </button>
      );
    }
    if (isIOS) {
      return (
        <>
          <button
            type="button"
            className="pwa-install-inline press"
            onClick={() => setShowIOSGuide((v) => !v)}
            data-testid="pwa-ios-btn"
          >
            添加到 iPhone / iPad 主屏幕
          </button>
          {showIOSGuide && (
            <div className="pwa-ios-guide" role="region" aria-label="iOS 安装说明">
              <p>1. 点击 Safari 底部工具栏的「分享」图标。</p>
              <p>2. 向下滑动并点击「添加到主屏幕」。</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowIOSGuide(false)}
              >
                知道了
              </button>
            </div>
          )}
        </>
      );
    }
    return null;
  }

  return (
    <section className="card stack" aria-label="离线与桌面安装" data-testid="settings-pwa">
      <div>
        <div style={{ fontWeight: 700 }}>离线使用与安装</div>
        <p className="muted" style={{ marginTop: 4 }}>
          {isInstalled
            ? '当前已以独立应用模式运行，已缓存的页面与音频可在断网时继续使用。'
            : '应用已开启离线缓存，安装到桌面后可像原生 App 一样全屏打开并离线练习。'}
        </p>
      </div>

      {isInstalled ? (
        <div className="pwa-status-badge" data-testid="pwa-installed-badge">
          已安装到主屏幕
        </div>
      ) : isInstallable ? (
        <button
          type="button"
          className="btn-primary press"
          onClick={() => void install()}
          data-testid="pwa-install-btn"
        >
          安装到主屏幕
        </button>
      ) : isIOS ? (
        <>
          <button
            type="button"
            className="btn-secondary press"
            onClick={() => setShowIOSGuide((v) => !v)}
            data-testid="pwa-ios-btn"
          >
            {showIOSGuide ? '收起 iOS 安装步骤' : '查看 iPhone / iPad 安装步骤'}
          </button>
          {showIOSGuide && (
            <div className="pwa-ios-guide" role="region" aria-label="iOS 安装说明">
              <p>1. 点击 Safari 底部工具栏的「分享」按钮。</p>
              <p>2. 向下滑动并选择「添加到主屏幕」。</p>
            </div>
          )}
        </>
      ) : (
        <p className="muted pwa-fallback-note" data-testid="pwa-ready-note">
          在 Chrome、Edge 或手机浏览器菜单中选择「安装应用 / 添加到主屏幕」即可离线快捷打开。
        </p>
      )}
    </section>
  );
}
