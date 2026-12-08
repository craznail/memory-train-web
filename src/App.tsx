import { Suspense, lazy, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Home } from './pages/Home';
import { OfflineIndicator } from './components/OfflineIndicator';
import { registerAndroidBackHandler } from './lib/native';
import { tryExitGuard } from './lib/exitGuard';

const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));
const ScoreReport = lazy(() => import('./pages/ScoreReport').then((m) => ({ default: m.ScoreReport })));
const WrongBook = lazy(() => import('./pages/WrongBook').then((m) => ({ default: m.WrongBook })));
const Records = lazy(() => import('./pages/Records').then((m) => ({ default: m.Records })));
const DailyTraining = lazy(() => import('./pages/DailyTraining').then((m) => ({ default: m.DailyTraining })));
const TestSession = lazy(() => import('./pages/TestSession').then((m) => ({ default: m.TestSession })));
const TestResult = lazy(() => import('./pages/TestResult').then((m) => ({ default: m.TestResult })));
const MethodsList = lazy(() => import('./pages/MethodsList').then((m) => ({ default: m.MethodsList })));
const ImageryStudio = lazy(() => import('./pages/studio/ImageryStudio').then((m) => ({ default: m.ImageryStudio })));
const EncodingStudio = lazy(() => import('./pages/studio/EncodingStudio').then((m) => ({ default: m.EncodingStudio })));
const AssociationStudio = lazy(() => import('./pages/studio/AssociationStudio').then((m) => ({ default: m.AssociationStudio })));
const PalaceStudio = lazy(() => import('./pages/studio/PalaceStudio').then((m) => ({ default: m.PalaceStudio })));
const TeachSession = lazy(() => import('./pages/TeachSession').then((m) => ({ default: m.TeachSession })));
const PracticeSession = lazy(() => import('./pages/PracticeSession').then((m) => ({ default: m.PracticeSession })));
const PracticeEnd = lazy(() => import('./pages/PracticeEnd').then((m) => ({ default: m.PracticeEnd })));

function RouteFallback() {
  return (
    <div className="app-shell">
      <div className="card muted" style={{ textAlign: 'center', padding: 24 }}>
        加载中…
      </div>
    </div>
  );
}

function AndroidBackHandler() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathnameRef = useRef(location.pathname);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(
    () =>
      registerAndroidBackHandler({
        getPathname: () => pathnameRef.current,
        goBack: () => {
          if (tryExitGuard()) return;
          navigate(-1);
        },
        goHome: () => {
          if (tryExitGuard()) return;
          navigate('/', { replace: true });
        },
      }),
    [navigate],
  );

  return null;
}

export default function App() {
  return (
    <HashRouter>
      <AndroidBackHandler />
      <OfflineIndicator />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/report" element={<ScoreReport />} />
          <Route path="/wrongbook" element={<WrongBook />} />
          <Route path="/records" element={<Records />} />
          <Route path="/daily" element={<DailyTraining />} />
          <Route path="/test" element={<TestSession />} />
          <Route path="/test/result" element={<TestResult />} />
          <Route path="/methods" element={<MethodsList />} />
          <Route path="/studio/imagery" element={<ImageryStudio />} />
          <Route path="/studio/encoding" element={<EncodingStudio />} />
          <Route path="/studio/association" element={<AssociationStudio />} />
          <Route path="/studio/palace" element={<PalaceStudio />} />
          <Route path="/teach" element={<TeachSession />} />
          <Route path="/teach/:methodId" element={<TeachSession />} />
          <Route path="/practice" element={<PracticeSession />} />
          <Route path="/practice/end" element={<PracticeEnd />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
