import { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom';
import Dashboard from './Dashboard';
import ProjectView from './ProjectView';

export const AuthContext = createContext<any>(null);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me')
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

function Login() {
  const { setUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        navigate('/');
      } else {
        setError('Invalid login credentials');
      }
    } catch {
      setError('An error occurred. Is backend running?');
    }
  };

  return (
    <div className="container flex-column" style={{ maxWidth: '400px', marginTop: '10vh' }}>
      <div className="glass-panel text-center">
        <h1 style={{ color: 'var(--primary)' }}>Revi</h1>
        <p>Revisionssichere Dokumentation</p>
        <form onSubmit={handleLogin} className="flex-column" style={{ marginTop: '2rem' }}>
          {error && <div className="badge danger" style={{ marginBottom: '1rem' }}>{error}</div>}
          <input 
            type="text" 
            placeholder="Benutzername oder E-Mail" 
            value={username} 
            onChange={(e) => setUsername(e.target.value)} 
            required 
          />
          <input 
            type="password" 
            placeholder="Passwort" 
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
            required 
          />
          <button type="submit" style={{ marginTop: '1rem' }}>Einloggen</button>
        </form>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useContext(AuthContext);
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <nav className="nav-bar">
        <Link to="/" className="nav-brand">Revi Dashboard</Link>
        <div className="nav-user">
          Eingeloggt als: {user.fullName} ({user.roles.join(', ')})
          <button className="secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={() => {
            fetch('/api/auth/logout', { method: 'POST' }).then(() => window.location.reload());
          }}>Logout</button>
        </div>
      </nav>
      
      <div style={{ flex: 1 }}>
        {children}
      </div>

      <div style={{ 
        height: '1px', 
        background: 'linear-gradient(90deg, transparent, rgba(59, 130, 246, 0.5), transparent)', 
        opacity: 0.5 
      }}></div>
      <footer style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        padding: '1.5rem 2rem', 
        color: '#64748b', 
        fontSize: '0.85rem', 
        background: 'rgba(11, 15, 25, 0.8)',
        backdropFilter: 'blur(12px)'
      }}>
        <div style={{ flex: 1, textAlign: 'left' }}>Revi v{new Date().getFullYear()}.0.0</div>
        <div style={{ flex: 1, textAlign: 'center', lineHeight: 1.4 }}>Made in Berlin<br/>with <span className="animated-heart">❤️</span></div>
        <div style={{ flex: 1, textAlign: 'right' }}>&copy; {new Date().getFullYear()} Revi Inc.</div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/project/:id" element={<ProtectedRoute><ProjectView /></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
