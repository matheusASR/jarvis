import { MotionConfig } from 'framer-motion';
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import { Shell } from '../components/layout/shell';
import { Button } from '../components/ui/button';
import { SessionProvider, useAuth } from '../features/auth/session';
import { EntriesProvider } from '../features/entries/quick-actions';
import { WorkspaceProvider, useWorkspace } from '../services/workspace';

const Home = lazy(() => import('../features/dashboard/home'));
const Finances = lazy(() => import('../features/finances/finances'));
const Health = lazy(() => import('../features/health/health'));
const Routine = lazy(() => import('../features/routine/routine'));
const Settings = lazy(() => import('../features/settings/settings'));
const Auth = lazy(() => import('../features/auth/auth-page'));
const Onboarding = lazy(() => import('../features/onboarding/onboarding'));

function Loading() {
  return <div className="skeleton" role="status" aria-label="Loading Jarvis" />;
}
function ProtectedRoutes() {
  const { session, localOnly, loading, recovery } = useAuth();
  if (loading) return <Loading />;
  if (recovery || (!session && !localOnly)) return <Navigate to="/auth" replace />;
  const owner = localOnly ? 'local-personal' : session!.user.id;
  return (
    <WorkspaceProvider key={owner} owner={owner} localOnly={localOnly}>
      <EntriesProvider>
        <Shell />
      </EntriesProvider>
    </WorkspaceProvider>
  );
}
function AuthRoute() {
  const auth = useAuth();
  if (auth.loading) return <Loading />;
  return !auth.recovery && (auth.session || auth.localOnly) ? <Navigate to="/" replace /> : <Auth />;
}
function HomeRoute() {
  const jarvis = useWorkspace();
  if (!jarvis.localOnly && jarvis.status === 'Synced' && !jarvis.workspace.profiles[0]?.onboarded)
    return <Navigate to="/onboarding" replace />;
  return <Home />;
}
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="screen-center">
          <div className="panel section-stack">
            <h1>Jarvis couldn’t open this page</h1>
            <Button onClick={() => window.location.reload()}>Reload Jarvis</Button>
          </div>
        </main>
      );
    return this.props.children;
  }
}
let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | undefined;
let announceUpdate = () => {};
let updateReady = false;
if (import.meta.env.PROD) {
  applyUpdate = registerSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      window.setInterval(
        () => {
          if (navigator.onLine) void registration.update().catch(() => {});
        },
        60 * 60 * 1000,
      );
    },
    onNeedRefresh() {
      updateReady = true;
      announceUpdate();
    },
  });
}
function AppUpdates() {
  const [available, setAvailable] = useState(updateReady);
  announceUpdate = () => setAvailable(true);
  return available ? (
    <div className="app-update notice wrap" role="status">
      A Jarvis update is ready.
      <Button size="small" onClick={() => void applyUpdate?.(true)}>
        Reload to update
      </Button>
    </div>
  ) : null;
}
export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <BrowserRouter>
          <SessionProvider>
            <Routes>
              <Route
                element={
                  <Suspense fallback={<Loading />}>
                    <Outlet />
                  </Suspense>
                }
              >
                <Route path="/auth" element={<AuthRoute />} />
                <Route element={<ProtectedRoutes />}>
                  <Route index element={<HomeRoute />} />
                  <Route path="/finances" element={<Finances />} />
                  <Route path="/health" element={<Health />} />
                  <Route path="/routine" element={<Routine />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/onboarding" element={<Onboarding />} />
                  <Route
                    path="*"
                    element={
                      <div className="panel section-stack">
                        <h1>Page unavailable</h1>
                        <Button asChild>
                          <a href="/">Return Home</a>
                        </Button>
                      </div>
                    }
                  />
                </Route>
              </Route>
            </Routes>
            <AppUpdates />
          </SessionProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </MotionConfig>
  );
}
