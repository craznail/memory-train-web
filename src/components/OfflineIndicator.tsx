import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="offline-pill" role="status" aria-live="polite" data-testid="offline-indicator">
      <span className="offline-dot" aria-hidden="true" />
      <span>离线模式 · 正在使用本机缓存</span>
    </div>
  );
}
