import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { stopPlayback } from './audio';

export type NativeBackAction = 'exit' | 'back' | 'home';

/**
 * Decide how the Android hardware/gesture back button should behave.
 * - On the root home screen (`/`), exit the app rather than looping back into
 *   sub-pages previously visited via `<Link to="/">`.
 * - On sub-pages, navigate back in history when available, otherwise jump home.
 */
export function resolveBackAction(pathname: string, canGoBack: boolean): NativeBackAction {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/') return 'exit';
  return canGoBack ? 'back' : 'home';
}

/** Configure the Android status bar to match the warm cream header palette. */
export function initNativeStatusBar(): void {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#FEF8F0' }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
}

/**
 * Subscribe to the Capacitor Android backButton event.
 * Returns a cleanup function; no-op outside native Capacitor runtimes.
 */
export function registerAndroidBackHandler(opts: {
  getPathname: () => string;
  goBack: () => void;
  goHome: () => void;
}): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  let disposed = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    stopPlayback();
    const action = resolveBackAction(opts.getPathname(), canGoBack);
    if (action === 'exit') {
      void CapApp.exitApp();
    } else if (action === 'back') {
      opts.goBack();
    } else {
      opts.goHome();
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      removeHandle = () => handle.remove();
    }
  });

  return () => {
    disposed = true;
    if (removeHandle) {
      void removeHandle();
      removeHandle = null;
    }
  };
}
