import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import './styles/global.css';
import './styles/records.css';
import App from './App';
import { startRecordsIfNeeded } from './lib/records';
import { initNativeStatusBar } from './lib/native';
import { applyFontScale, loadFontScale } from './lib/fontScalePrefs';

// 学习记录 (#18): the first run of this version fixes the day records start from.
startRecordsIfNeeded();
initNativeStatusBar();
applyFontScale(loadFontScale());

// Register PWA service worker for web offline caching (skip inside native Capacitor wrapper).
if (!Capacitor.isNativePlatform() && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
