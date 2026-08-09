import { useState, useEffect } from 'react';

interface Member {
  userId: string;
  userName: string;
  fullName: string;
  role: 'Viewer' | 'Editor';
}

interface PendingRequest {
  id: number;
  userId: string;
  userName: string;
  fullName: string;
  requestedRole: 'Viewer' | 'Editor';
  requestedAt: string;
}

interface PickableUser {
  id: string;
  userName: string;
  fullName: string;
}

// Owner-Ansicht fuer ein einzelnes Projekt: wer hat aktuell Viewer/Editor-Zugriff, wer hat eine
// offene Anfrage gestellt. Wird als Modal aus ProjectView.tsx heraus geoeffnet.
export default function ProjectAccessPanel({ projectId, ownerName, onClose }: { projectId: number; ownerName: string; onClose: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [users, setUsers] = useState<PickableUser[]>([]);
  const [addUserId, setAddUserId] = useState('');
  const [addRole, setAddRole] = useState<'Viewer' | 'Editor'>('Viewer');
  const [userSearch, setUserSearch] = useState('');
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    const [accessRes, usersRes] = await Promise.all([
      fetch(`/api/access/projects/${projectId}`),
      fetch('/api/access/users')
    ]);
    if (accessRes.ok) {
      const data = await accessRes.json();
      setMembers(data.members);
      setPendingRequests(data.pendingRequests);
    }
    if (usersRes.ok) setUsers(await usersRes.json());
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const grantableUsers = users.filter(u => !members.some(m => m.userId === u.id));
  
  const filteredUsers = grantableUsers.filter(u => 
    u.fullName.toLowerCase().includes(userSearch.toLowerCase()) || 
    u.userName.toLowerCase().includes(userSearch.toLowerCase())
  );

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUserId) return;
    const res = await fetch(`/api/access/projects/${projectId}/grant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: addUserId, role: addRole })
    });
    if (res.ok) {
      setAddUserId('');
      setUserSearch('');
      setShowAddModal(false);
      fetchData();
    } else {
      alert(await res.text() || 'Zugriff konnte nicht vergeben werden.');
    }
  };

  const handleRoleChange = async (userId: string, role: 'Viewer' | 'Editor') => {
    await fetch(`/api/access/projects/${projectId}/grant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role })
    });
    fetchData();
  };

  const handleRevoke = async (userId: string) => {
    await fetch(`/api/access/projects/${projectId}/members/${userId}`, { method: 'DELETE' });
    fetchData();
  };

  const handleApprove = async (requestId: number) => {
    const res = await fetch(`/api/access/requests/${requestId}/approve`, { method: 'POST' });
    if (res.ok) fetchData();
  };

  const handleReject = async (requestId: number) => {
    const res = await fetch(`/api/access/requests/${requestId}/reject`, { method: 'POST' });
    if (res.ok) fetchData();
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div className="glass-panel flex-column" style={{ width: '100%', maxWidth: '640px', maxHeight: '85vh', overflowY: 'auto' }}>
        <div className="flex-between">
          <h2 style={{ margin: 0 }}>Zugriffsrechte verwalten</h2>
          <button type="button" style={{ background: 'transparent', color: '#94a3b8', fontSize: '1.5rem', padding: 0 }} onClick={onClose}>✕</button>
        </div>
        <p style={{ color: '#94a3b8', fontSize: '0.85rem', margin: '0.25rem 0 1.5rem' }}>Owner: {ownerName}</p>

        {loading ? (
          <p style={{ color: '#94a3b8' }}>Lädt...</p>
        ) : (
          <>
            {pendingRequests.length > 0 && (
              <div style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>Offene Anfragen</h3>
                <div className="flex-column" style={{ gap: '0.5rem' }}>
                  {pendingRequests.map(r => (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.9rem', background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.3)', borderRadius: '0.5rem' }}>
                      <div>
                        <strong style={{ fontSize: '0.9rem' }}>{r.fullName}</strong>
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}> ({r.userName}) möchte <strong>{r.requestedRole === 'Editor' ? 'Editor' : 'Viewer'}</strong>-Zugriff</span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button type="button" className="secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => handleReject(r.id)}>Ablehnen</button>
                        <button type="button" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => handleApprove(r.id)}>Annehmen</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>Mitglieder mit Zugriff</h3>
            {members.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Bisher hat niemand außer dem Owner Zugriff.</p>
            ) : (
              <div className="flex-column" style={{ gap: '0.5rem', marginBottom: '1.5rem' }}>
                {members.map(m => (
                  <div key={m.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.9rem', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{m.fullName}</strong>
                      <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}> ({m.userName})</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <select value={m.role} onChange={e => handleRoleChange(m.userId, e.target.value as 'Viewer' | 'Editor')} style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}>
                        <option value="Viewer">Viewer</option>
                        <option value="Editor">Editor</option>
                      </select>
                      <button type="button" className="secondary" style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', color: '#fca5a5' }} onClick={() => handleRevoke(m.userId)}>Entfernen</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-start' }}>
              <button type="button" onClick={() => setShowAddModal(true)}>+ Benutzer hinzufügen</button>
            </div>
          </>
        )}
      </div>

      {showAddModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div className="glass-panel flex-column" style={{ width: '100%', maxWidth: '400px', overflow: 'visible' }}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>Zugriff vergeben</h2>
              <button type="button" style={{ background: 'transparent', color: '#94a3b8', fontSize: '1.5rem', padding: 0 }} onClick={() => setShowAddModal(false)}>✕</button>
            </div>
            
            <form onSubmit={handleGrant} className="flex-column" style={{ gap: '1rem' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>Benutzer suchen <span style={{ color: '#ef4444' }}>*</span></label>
                <input 
                  type="text" 
                  placeholder="Name oder Username..." 
                  value={userSearch}
                  onChange={e => {
                    setUserSearch(e.target.value);
                    setAddUserId('');
                    setShowUserDropdown(true);
                  }}
                  onFocus={() => setShowUserDropdown(true)}
                  onBlur={() => setTimeout(() => setShowUserDropdown(false), 200)}
                  style={{ width: '100%' }}
                  required={!addUserId}
                />
                {showUserDropdown && filteredUsers.length > 0 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem', maxHeight: '180px', overflowY: 'auto', zIndex: 100, marginTop: '4px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
                    {filteredUsers.map(u => (
                      <div 
                        key={u.id}
                        style={{ padding: '0.6rem 0.8rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.9rem' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        onClick={() => {
                          setAddUserId(u.id);
                          setUserSearch(`${u.fullName} (${u.userName})`);
                          setShowUserDropdown(false);
                        }}
                      >
                        {u.fullName} <span style={{ color: '#94a3b8', fontSize: '0.9em' }}>({u.userName})</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>Rolle</label>
                <select value={addRole} onChange={e => setAddRole(e.target.value as 'Viewer' | 'Editor')} style={{ width: '100%' }}>
                  <option value="Viewer">Viewer</option>
                  <option value="Editor">Editor</option>
                </select>
              </div>

              <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button type="button" className="secondary" onClick={() => setShowAddModal(false)}>Abbrechen</button>
                <button type="submit">Hinzufügen</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
