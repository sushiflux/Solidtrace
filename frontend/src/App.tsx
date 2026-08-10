import { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Dashboard from './Dashboard';
import ProjectView from './ProjectView';
import ChangePassword from './ChangePassword';
import Login from './Login';
import AdminDashboard from './AdminDashboard';
import UserManagement from './UserManagement';
import AdminProjectAccess from './AdminProjectAccess';
import AuditLog from './AuditLog';
import SystemSettings from './SystemSettings';
import AccountSecurity from './AccountSecurity';
import Sidebar from './Sidebar';
import SystemInfo from './SystemInfo';

const originalFetch = window.fetch;
window.fetch = async (...args) => {
  let [resource, config] = args;
  if (!config) config = {};
  if (config.method && config.method.toUpperCase() !== 'GET') {
    const token = sessionStorage.getItem('csrf_token');
    if (token) {
      if (!config.headers) config.headers = {};
      if (config.headers instanceof Headers) {
        config.headers.set('X-CSRF-TOKEN', token);
      } else {
        (config.headers as Record<string, string>)['X-CSRF-TOKEN'] = token;
      }
    }
  }
  return originalFetch(resource, config);
};

export const AuthContext = createContext<any>(null);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/csrf')
      .then(res => res.json())
      .then(data => {
        if (data.token) sessionStorage.setItem('csrf_token', data.token);
      })
      .then(() => fetch('/api/auth/me'))
      .then(res => res.ok ? res.json() : null)
      .then(data => setUser(data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useContext(AuthContext);
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  // TOTP oder FIDO2 ist systemweit Pflicht (SystemSettings), aber dieser User hat noch keinen
  // zweiten Faktor eingerichtet - erzwingt einen Zwischenstopp auf der Konto-Sicherheit-Seite,
  // analog zum MustChangePassword-Zwang oben.
  if (!user.mustChangePassword && user.mustSetupMfa && location.pathname !== '/account/security') {
    return <Navigate to="/account/security" replace />;
  }
  if (user.roles?.includes('Admin') && location.pathname.startsWith('/project')) {
    return <Navigate to="/" replace />;
  }
  if (!user.roles?.includes('Admin') && location.pathname.startsWith('/admin')) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="app-shell">
      <Sidebar isAdmin={!!user.roles?.includes('Admin')} user={user} />

      <div className="app-main">
        <div style={{ flex: 1 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function HomeRouter() {
  const { user } = useContext(AuthContext);
  if (user?.roles?.includes('Admin')) {
    return <AdminDashboard />;
  }
  return <Dashboard />;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
          <Route path="/" element={<ProtectedRoute><HomeRouter /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute><UserManagement /></ProtectedRoute>} />
          <Route path="/admin/project-access" element={<ProtectedRoute><AdminProjectAccess /></ProtectedRoute>} />
          <Route path="/admin/audit-log" element={<ProtectedRoute><AuditLog /></ProtectedRoute>} />
          <Route path="/admin/settings" element={<ProtectedRoute><SystemSettings /></ProtectedRoute>} />
          <Route path="/account/security" element={<ProtectedRoute><AccountSecurity /></ProtectedRoute>} />
          <Route path="/system/info" element={<ProtectedRoute><SystemInfo /></ProtectedRoute>} />
          <Route path="/project/:id" element={<ProtectedRoute><ProjectView /></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
