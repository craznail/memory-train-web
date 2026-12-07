import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import './styles/records.css';
import App from './App';
import { startRecordsIfNeeded } from './lib/records';
import { initNativeStatusBar } from './lib/native';

// 学习记录 (#18): the first run of this version fixes the day records start from.
startRecordsIfNeeded();
initNativeStatusBar();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
