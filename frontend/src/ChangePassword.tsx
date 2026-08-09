import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from './App';

export default function ChangePassword() {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user, setUser } = useContext(AuthContext);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPassword, newPassword })
    });

    if (res.ok) {
      setUser({ ...user, mustChangePassword: false });
      navigate('/');
    } else {
      const data = await res.json();
      setError(data.message || 'Fehler beim Ändern des Passworts.');
    }
  };

  return (
    <div className="login-container">
      <div className="glass-panel" style={{ width: '100%', maxWidth: '400px', padding: '2rem' }}>
        <h2 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>Passwort ändern</h2>
        <p style={{ marginBottom: '1.5rem', textAlign: 'center', fontSize: '0.9rem', color: '#cbd5e1' }}>
          Aus Sicherheitsgründen musst du dein initiales Passwort jetzt ändern.
        </p>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 500 }}>
              Aktuelles Passwort <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="password"
              className="glass-input"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 500 }}>
              Neues Passwort <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="password"
              className="glass-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          {error && <div style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</div>}
          <button type="submit" className="action-button" style={{ marginTop: '1rem', width: '100%' }}>
            Passwort aktualisieren
          </button>
        </form>
      </div>
    </div>
  );
}
