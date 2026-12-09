import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api, setUnauthorizedHandler } from './api/client.js';
import { AppShell } from './components/AppShell.jsx';
import { TaskBoardPage } from './pages/TaskBoardPage.jsx';
import { NewTaskPage } from './pages/NewTaskPage.jsx';
import { TaskDetailsPage } from './pages/TaskDetailsPage.jsx';
import { TodayFocusPage } from './pages/TodayFocusPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignupPage } from './pages/SignupPage.jsx';

function ProtectedRoute({ user, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export function App() {
  const [health, setHealth] = useState(null);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [logoutError, setLogoutError] = useState('');

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setLogoutError('');
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.health(), api.auth.me()]).then(([healthRes, meRes]) => {
      if (!active) return;
      if (healthRes.status === 'fulfilled') {
        setHealth(healthRes.value);
      } else {
        setHealth({ ok: false, aiConfigured: false });
      }
      if (meRes.status === 'fulfilled') {
        setUser(meRes.value.user);
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleAuthSuccess(authenticatedUser) {
    setLogoutError('');
    setUser(authenticatedUser);
  }

  async function handleLogout() {
    setLogoutError('');
    try {
      await api.auth.logout();
      setUser(null);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        return;
      }
      setLogoutError(err.message || 'Failed to log out. Please try again.');
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Loading TaskFlow AI...
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/" replace /> : <LoginPage onAuthSuccess={handleAuthSuccess} />}
        />
        <Route
          path="/signup"
          element={user ? <Navigate to="/" replace /> : <SignupPage onAuthSuccess={handleAuthSuccess} />}
        />
        <Route
          path="/"
          element={
            <ProtectedRoute user={user}>
              <AppShell
                health={health}
                user={user}
                onLogout={handleLogout}
                logoutError={logoutError}
                onDismissLogoutError={() => setLogoutError('')}
              >
                <TaskBoardPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/tasks/new"
          element={
            <ProtectedRoute user={user}>
              <AppShell
                health={health}
                user={user}
                onLogout={handleLogout}
                logoutError={logoutError}
                onDismissLogoutError={() => setLogoutError('')}
              >
                <NewTaskPage health={health} user={user} />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/tasks/:id"
          element={
            <ProtectedRoute user={user}>
              <AppShell
                health={health}
                user={user}
                onLogout={handleLogout}
                logoutError={logoutError}
                onDismissLogoutError={() => setLogoutError('')}
              >
                <TaskDetailsPage health={health} />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route
          path="/today"
          element={
            <ProtectedRoute user={user}>
              <AppShell
                health={health}
                user={user}
                onLogout={handleLogout}
                logoutError={logoutError}
                onDismissLogoutError={() => setLogoutError('')}
              >
                <TodayFocusPage />
              </AppShell>
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
