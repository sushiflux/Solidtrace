import { useState, useEffect, useRef } from 'react';

interface PendingRequest {
  id: number;
  projectId: number;
  projectName: string;
  userId: string;
  userName: string;
  fullName: string;
  requestedRole: 'Viewer' | 'Editor';
  requestedAt: string;
}

// Glocke mit Zaehler fuer offene Zugriffsanfragen (Projekte, die der aktuelle User besitzt,
// bzw. alle Anfragen fuer Admins). Popover statt eigener Seite - Owner sollen Anfragen direkt
// annehmen/ablehnen koennen, ohne die Seite zu wechseln.
export default function AccessRequestsBell() {
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const fetchRequests = async () => {
    const res = await fetch('/api/access/requests/pending');
    if (res.ok) setRequests(await res.json());
  };

  useEffect(() => {
    fetchRequests();
    const interval = setInterval(fetchRequests, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleApprove = async (id: number) => {
    const res = await fetch(`/api/access/requests/${id}/approve`, { method: 'POST' });
    if (res.ok) fetchRequests();
  };

  const handleReject = async (id: number) => {
    const res = await fetch(`/api/access/requests/${id}/reject`, { method: 'POST' });
    if (res.ok) fetchRequests();
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => {
          // Beim Oeffnen zusaetzlich zum 30s-Poll frisch laden - sonst koennte die Liste bis zu
          // 30 Sekunden alt sein, wenn gerade erst jemand eine neue Anfrage gestellt hat.
          const willOpen = !open;
          setOpen(willOpen);
          if (willOpen) fetchRequests();
        }}
        title="Zugriffsanfragen"
        style={{ position: 'relative', background: 'transparent', border: 'none', padding: '0.25rem', color: open ? '#fff' : '#94a3b8', cursor: 'pointer', borderRadius: '0.25rem' }}
        onMouseEnter={e => e.currentTarget.style.color = '#fff'}
        onMouseLeave={e => e.currentTarget.style.color = open ? '#fff' : '#94a3b8'}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
        </svg>
        {requests.length > 0 && (
          <span style={{ position: 'absolute', top: '-2px', right: '-2px', background: '#ef4444', color: 'white', borderRadius: '50%', minWidth: '14px', height: '14px', fontSize: '9px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 2px', lineHeight: 1 }}>
            {requests.length > 9 ? '9+' : requests.length}
          </span>
        )}
      </button>

      {open && (
        <div style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: '0.5rem', width: '320px', maxHeight: '400px', overflowY: 'auto', background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.75rem', boxShadow: '0 10px 40px rgba(0,0,0,0.5)', zIndex: 100, padding: '0.75rem' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.5rem', color: '#f8fafc' }}>Zugriffsanfragen</div>
          {requests.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>Keine offenen Anfragen.</p>
          ) : (
            <div className="flex-column" style={{ gap: '0.5rem' }}>
              {requests.map(r => (
                <div key={r.id} data-testid={`access-request-${r.projectId}`} style={{ padding: '0.6rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', color: '#f8fafc' }}>
                    <strong>{r.fullName}</strong> möchte <strong>{r.requestedRole === 'Editor' ? 'Editor' : 'Viewer'}</strong>-Zugriff auf <strong>{r.projectName}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem' }}>
                    <button type="button" className="secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', flex: 1 }} onClick={() => handleReject(r.id)}>Ablehnen</button>
                    <button type="button" style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', flex: 1 }} onClick={() => handleApprove(r.id)}>Annehmen</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
