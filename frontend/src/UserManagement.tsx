import { useState, useEffect } from 'react';

interface User {
  id: string;
  userName: string;
  email: string;
  fullName: string;
  mustChangePassword: boolean;
  isLockedOut: boolean;
  roles: string[];
}

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Form State
  const [userName, setUserName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const fetchUsers = async () => {
    const res = await fetch('/api/users');
    if (res.ok) setUsers(await res.json());
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const resetForm = () => {
    setUserName('');
    setFullName('');
    setEmail('');
    setPassword('');
    setMustChangePassword(true);
    setIsAdmin(false);
    setEditingUser(null);
    setShowModal(false);
  };

  const openEditModal = (user: User) => {
    setEditingUser(user);
    setUserName(user.userName);
    setFullName(user.fullName);
    setEmail(user.email);
    setMustChangePassword(user.mustChangePassword);
    setIsAdmin(user.roles.includes('Admin'));
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const roles = isAdmin ? ['Admin'] : [];
    if (editingUser) {
      // Edit mode (Update roles and password policy)
      const res = await fetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mustChangePassword,
          roles
        })
      });
      if (res.ok) {
        resetForm();
        fetchUsers();
      }
    } else {
      // Create mode
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName,
          fullName,
          email,
          password,
          mustChangePassword,
          roles
        })
      });
      if (res.ok) {
        resetForm();
        fetchUsers();
      } else {
        const errors = await res.json();
        alert('Fehler beim Erstellen: ' + JSON.stringify(errors));
      }
    }
  };

  const toggleLock = async (user: User) => {
    const confirmMessage = user.isLockedOut ? 'Benutzer wirklich entsperren?' : 'Benutzer wirklich sperren? (Kann sich nicht mehr einloggen)';
    if (!window.confirm(confirmMessage)) return;

    const res = await fetch(`/api/users/${user.id}/lock`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isLockedOut: !user.isLockedOut })
    });

    if (res.ok) {
      fetchUsers();
    } else {
      const err = await res.text();
      alert('Fehler: ' + err);
    }
  };

  return (
    <div className="container flex-column">
      <div className="flex-between" style={{ marginBottom: '2rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 600, color: '#f8fafc' }}>Benutzerverwaltung</h1>
          <p style={{ color: '#94a3b8', marginTop: '0.5rem', fontSize: '0.95rem' }}>Verwalten Sie Benutzer und ihre Systemberechtigungen.</p>
        </div>
        <button onClick={() => setShowModal(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          Neuer Benutzer
        </button>
      </div>

      <div className="glass-panel">
        <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <th style={{ padding: '1rem' }}>Username</th>
              <th style={{ padding: '1rem' }}>Name</th>
              <th style={{ padding: '1rem' }}>Administrator</th>
              <th style={{ padding: '1rem' }}>Status</th>
              <th style={{ padding: '1rem', textAlign: 'right' }}>Aktionen</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', opacity: u.isLockedOut ? 0.6 : 1 }}>
                <td style={{ padding: '1rem' }}><strong>{u.userName}</strong></td>
                <td style={{ padding: '1rem' }}>
                  {u.fullName}<br />
                  <small style={{ color: '#94a3b8' }}>{u.email}</small>
                </td>
                <td style={{ padding: '1rem' }}>
                  {u.roles.includes('Admin') ? (
                    <span className="badge" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)' }}>Admin</span>
                  ) : (
                    <span style={{ color: '#64748b' }}>—</span>
                  )}
                </td>
                <td style={{ padding: '1rem' }}>
                  {u.isLockedOut ? (
                    <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#f87171' }}>Gesperrt</span>
                  ) : (
                    <span className="badge success">Aktiv</span>
                  )}
                  {u.mustChangePassword && !u.isLockedOut && (
                    <div style={{ fontSize: '0.75rem', color: '#fbbf24', marginTop: '0.25rem' }}>Muss PW ändern</div>
                  )}
                </td>
                <td style={{ padding: '1rem', textAlign: 'right' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button 
                      className="secondary" 
                      title="Bearbeiten"
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }} 
                      onClick={() => openEditModal(u)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    </button>
                    <button 
                      className="secondary" 
                      title={u.isLockedOut ? 'Entsperren' : 'Sperren'}
                      style={{ 
                        padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: u.isLockedOut ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)', 
                        color: u.isLockedOut ? '#60a5fa' : '#f87171', 
                        borderColor: u.isLockedOut ? 'rgba(59, 130, 246, 0.3)' : 'rgba(239, 68, 68, 0.3)' 
                      }}
                      onClick={() => toggleLock(u)}
                    >
                      {u.isLockedOut ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, backdropFilter: 'blur(8px)' }}>
          <div className="settings-card flex-column" style={{ width: '550px', padding: '2.5rem', margin: '1rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ marginTop: 0, color: '#f8fafc', fontSize: '1.5rem' }}>{editingUser ? 'Benutzer bearbeiten' : 'Neuer Benutzer'}</h2>
            
            <form onSubmit={handleSubmit} className="flex-column" style={{ gap: '1.5rem' }}>
              
              {!editingUser && (
                <div className="flex-column" style={{ gap: '1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.4rem', color: '#94a3b8', fontWeight: 500 }}>Username <span style={{ color: '#ef4444' }}>*</span></label>
                    <input type="text" value={userName} onChange={e => setUserName(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.4rem', color: '#94a3b8', fontWeight: 500 }}>Vollständiger Name <span style={{ color: '#ef4444' }}>*</span></label>
                      <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} required style={{ width: '100%' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.4rem', color: '#94a3b8', fontWeight: 500 }}>E-Mail <span style={{ color: '#ef4444' }}>*</span></label>
                      <input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.4rem', color: '#94a3b8', fontWeight: 500 }}>Passwort <span style={{ color: '#ef4444' }}>*</span></label>
                    <input type="text" value={password} onChange={e => setPassword(e.target.value)} required placeholder="Min. 12 Zeichen, inkl. Sonderzeichen" style={{ width: '100%' }} />
                  </div>
                </div>
              )}

              {editingUser && (
                <div style={{ padding: '1.25rem', background: 'rgba(0,0,0,0.2)', borderRadius: '0.75rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 600, color: '#f8fafc' }}>{editingUser.fullName}</div>
                  <div style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '0.75rem' }}>{editingUser.userName}</div>
                  <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0, fontStyle: 'italic', lineHeight: 1.5 }}>
                    Name, Email und Password können bei existierenden Accounts nicht direkt über das Dashboard geändert werden (Audit-Schutz).
                  </p>
                </div>
              )}

              <div className="flex-column" style={{ gap: '0.75rem' }}>
                <div className="settings-row" style={{ padding: '1.25rem', gap: '1.25rem', alignItems: 'flex-start' }}>
                  <div className="toggle-switch" style={{ marginTop: '0.2rem' }}>
                    <input 
                      type="checkbox" 
                      id="isAdmin" 
                      checked={isAdmin} 
                      onChange={e => setIsAdmin(e.target.checked)} 
                    />
                    <label htmlFor="isAdmin" className="toggle-slider"></label>
                  </div>
                  <div className="settings-row-text">
                    <div className="settings-row-title" style={{ fontSize: '0.95rem' }}>Administrator</div>
                    <div className="settings-row-desc" style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                      Globaler Zugriff auf Benutzerverwaltung, Systemeinstellungen und alle Projekte. Zugriff auf einzelne Projekte wird nicht mehr hier vergeben, sondern vom jeweiligen Projekt-Owner direkt im Projekt.
                    </div>
                  </div>
                </div>

                <div className="settings-row" style={{ padding: '1.25rem', gap: '1.25rem' }}>
                  <div className="toggle-switch">
                    <input 
                      type="checkbox" 
                      id="mustChangePwd"
                      checked={mustChangePassword} 
                      onChange={e => setMustChangePassword(e.target.checked)} 
                    />
                    <label htmlFor="mustChangePwd" className="toggle-slider"></label>
                  </div>
                  <div className="settings-row-text">
                    <div className="settings-row-title" style={{ fontSize: '0.95rem' }}>Passwort zurücksetzen</div>
                    <div className="settings-row-desc" style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                      Benutzer muss Passwort beim (nächsten) Login ändern
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '1.5rem', gap: '1rem' }}>
                <button type="button" className="secondary" onClick={resetForm}>Abbrechen</button>
                <button type="submit">{editingUser ? 'Speichern' : 'Benutzer erstellen'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
