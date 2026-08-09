import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from './App';
import { isWebAuthnSupported, loginWithFido2 } from './webauthn';

export default function Login() {
  const { setUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [fido2Busy, setFido2Busy] = useState(false);

  const handleFido2Login = async () => {
    if (!username) {
      setError('Bitte zuerst den Benutzernamen eingeben.');
      return;
    }
    setError('');
    setFido2Busy(true);
    try {
      const data = await loginWithFido2(username);
      setUser(data);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Anmeldung mit Sicherheitsschlüssel fehlgeschlagen.');
    } finally {
      setFido2Busy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.requiresTwoFactor) {
          setRequiresTwoFactor(true);
          return;
        }
        setUser(data);
        navigate('/');
      } else {
        setError('Ungültige Anmeldedaten');
      }
    } catch {
      setError('Ein Fehler ist aufgetreten.');
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: twoFactorCode })
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        navigate('/');
      } else {
        const data = await res.json().catch(() => null);
        setError(data?.message || 'Ungültiger Code.');
      }
    } catch {
      setError('Ein Fehler ist aufgetreten.');
    }
  };

  const features = [
    { title: 'Kryptografische Hash-Kette', text: 'Jede Änderung wird unveränderlich versiegelt.' },
    { title: 'Lückenlose Nachvollziehbarkeit', text: 'Wer, wann, wo, was und warum – immer beantwortet.' },
    { title: 'Beweissicherung durch Medien', text: 'Fotos, Screenshots und Protokolle als Nachweis.' },
    { title: 'Strikte Rollentrennung', text: 'Admin, Editor und Auditor sauber getrennt.' },
  ];

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh', overflow: 'hidden' }}>

      {/* Left Form Area (1/3) */}
      <div
        style={{
          flex: '1 1 33%',
          minWidth: '380px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '4rem',
          background: 'var(--bg-color)',
          borderRight: '1px solid var(--glass-border)',
          zIndex: 10
        }}
        className="login-sidebar"
      >
        {requiresTwoFactor ? (
          <form onSubmit={handleVerifyTwoFactor} style={{ maxWidth: '400px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {error && <div className="badge danger" style={{ padding: '0.75rem', borderRadius: '0.375rem', textAlign: 'center' }}>{error}</div>}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>
                Code aus deiner Authenticator-App <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 0, marginBottom: '0.75rem' }}>
                Alternativ kannst du einen Wiederherstellungscode eingeben.
              </p>
              <input
                type="text"
                inputMode="numeric"
                className="glass-input"
                style={{ width: '100%', padding: '0.85rem', background: '#161e2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.375rem' }}
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                required
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="action-button"
              style={{ marginTop: '0.5rem', padding: '0.9rem', fontSize: '1.05rem', fontWeight: 600, width: '100%', borderRadius: '0.375rem' }}
            >
              Bestätigen
            </button>

            <button
              type="button"
              className="secondary"
              style={{ width: '100%' }}
              onClick={() => { setRequiresTwoFactor(false); setTwoFactorCode(''); setError(''); }}
            >
              Zurück
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} style={{ maxWidth: '400px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {error && <div className="badge danger" style={{ padding: '0.75rem', borderRadius: '0.375rem', textAlign: 'center' }}>{error}</div>}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>Benutzername oder E-Mail <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                type="text"
                className="glass-input"
                style={{ width: '100%', padding: '0.85rem', background: '#161e2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.375rem' }}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>Passwort <span style={{ color: '#ef4444' }}>*</span></label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="glass-input"
                  style={{ width: '100%', padding: '0.85rem', paddingRight: '2.75rem', background: '#161e2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.375rem' }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                  style={{
                    position: 'absolute',
                    right: '0.75rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: '#94a3b8',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  {showPassword ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.6 18.6 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="action-button"
              style={{ marginTop: '1.5rem', padding: '0.9rem', fontSize: '1.05rem', fontWeight: 600, width: '100%', borderRadius: '0.375rem' }}
            >
              Anmelden
            </button>

            {isWebAuthnSupported() && (
              <button
                type="button"
                className="secondary"
                style={{ width: '100%' }}
                disabled={fido2Busy}
                onClick={handleFido2Login}
              >
                {fido2Busy ? 'Warte auf Gerät...' : '🔑 Mit Sicherheitsschlüssel anmelden'}
              </button>
            )}
          </form>
        )}
      </div>

      {/* Right Brand Area (2/3) */}
      <div
        className="login-image-area"
        style={{
          flex: '2 1 67%',
          position: 'relative',
          backgroundColor: '#020617'
        }}
      >
        <img
          src="/images/synshift_login_bg.png"
          alt="SynShift Background"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, var(--bg-color) 0%, rgba(2,6,23,0.85) 30%, rgba(2,6,23,0.2) 65%, transparent 100%)' }} />

        {/* Seamless Content Area */}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 5rem' }}>
          
          <div style={{ maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '5.5rem' }}>
            {/* Logo */}
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '1.5rem' }}>
              <img src="/images/only_logo_white.png" alt="" height={150} style={{ opacity: 0.9 }} />
              <img src="/images/solidtrace_wordmark_white.png" alt="Solidtrace" height={100} style={{ transform: 'translateY(15px)' }} />
            </div>

            {/* Features */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
              {features.map((f) => (
                <div key={f.title} style={{ display: 'flex', alignItems: 'flex-start', gap: '1.25rem' }}>
                  <div style={{ 
                    display: 'flex', alignItems: 'center', justifyContent: 'center', 
                    width: '32px', height: '32px', borderRadius: '50%', 
                    background: 'rgba(45, 212, 191, 0.15)', flexShrink: 0, marginTop: '0.15rem' 
                  }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2dd4bf" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ color: '#ffffff', fontWeight: 600, fontSize: '1.15rem', letterSpacing: '0.01em' }}>{f.title}</div>
                    <div style={{ color: '#cbd5e1', fontSize: '0.95rem', marginTop: '0.25rem', lineHeight: 1.6 }}>{f.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Floating Copyright */}
        <div style={{ position: 'absolute', bottom: '2rem', right: '3rem', fontSize: '0.85rem', color: 'rgba(255,255,255,0.4)', letterSpacing: '0.05em' }}>
          &copy; {new Date().getFullYear()} SynShift Labs. Alle Rechte vorbehalten.
        </div>
      </div>
    </div>
  );
}
