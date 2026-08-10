import { useState, useEffect } from 'react';

interface AuditLogEntry {
  id: number;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  details: string;
}

const ACTION_LABELS: Record<string, string> = {
  ProjectActivated: 'Projekt reaktiviert',
  ProjectDeactivated: 'Projekt deaktiviert',
  ProjectOwnerTransferred: 'Owner übertragen',
  ProjectAccessGranted: 'Zugriff vergeben',
  ProjectAccessRevoked: 'Zugriff entzogen',
  ProjectAccessRequestApproved: 'Anfrage genehmigt',
  ProjectAccessRequestRejected: 'Anfrage abgelehnt',
  SystemSettingsChanged: 'Systemeinstellungen geändert',
  LdapSettingsChanged: 'LDAP-Einstellungen geändert',
  UserCreated: 'Benutzer angelegt',
  UserRoleChanged: 'Rolle geändert',
  UserLocked: 'Benutzer gesperrt',
  UserUnlocked: 'Benutzer entsperrt'
};

const ACTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  ProjectActivated: { bg: 'rgba(16, 185, 129, 0.15)', text: '#6ee7b7', border: 'rgba(16, 185, 129, 0.3)' },
  ProjectDeactivated: { bg: 'rgba(239, 68, 68, 0.15)', text: '#fca5a5', border: 'rgba(239, 68, 68, 0.3)' },
  UserLocked: { bg: 'rgba(239, 68, 68, 0.15)', text: '#fca5a5', border: 'rgba(239, 68, 68, 0.3)' },
  UserUnlocked: { bg: 'rgba(16, 185, 129, 0.15)', text: '#6ee7b7', border: 'rgba(16, 185, 129, 0.3)' },
  ProjectAccessRequestRejected: { bg: 'rgba(239, 68, 68, 0.15)', text: '#fca5a5', border: 'rgba(239, 68, 68, 0.3)' }
};

const defaultColor = { bg: 'rgba(59, 130, 246, 0.15)', text: '#93c5fd', border: 'rgba(59, 130, 246, 0.3)' };

export default function AuditLog() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetch('/api/audit-log?take=300')
      .then(res => res.ok ? res.json() : [])
      .then(data => { setEntries(data); setLoading(false); });
  }, []);

  const filtered = entries.filter(e => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return e.userName.toLowerCase().includes(q) ||
      e.details.toLowerCase().includes(q) ||
      (ACTION_LABELS[e.action] ?? e.action).toLowerCase().includes(q);
  });

  return (
    <div className="container flex-column">
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>Audit-Log</h1>
        <p style={{ color: '#94a3b8', marginTop: '0.5rem' }}>
          Unveränderliches Protokoll administrativer Aktionen — wer hat wann Projekte deaktiviert, Rechte vergeben oder Einstellungen geändert.
        </p>
      </div>

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', marginBottom: '1.5rem' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: '0.75rem', pointerEvents: 'none' }}>
          <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
        <input
          type="text"
          placeholder="Log durchsuchen (Benutzer, Aktion, Details)..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ width: '340px', padding: '0.55rem 0.75rem 0.55rem 2.25rem', fontSize: '0.9rem' }}
        />
      </div>

      {loading ? (
        <div className="glass-panel text-center" style={{ padding: '2rem' }}><p>Lädt...</p></div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel text-center" style={{ padding: '2rem' }}>
          <p>{search ? `Keine Einträge gefunden für "${search}".` : 'Noch keine administrativen Aktionen protokolliert.'}</p>
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: 0 }}>
          <table style={{ margin: 0 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Zeitpunkt</th>
                <th style={{ textAlign: 'left' }}>Benutzer</th>
                <th style={{ textAlign: 'left' }}>Aktion</th>
                <th style={{ textAlign: 'left' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(e => {
                const color = ACTION_COLORS[e.action] ?? defaultColor;
                return (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: 'nowrap', color: '#94a3b8', fontSize: '0.85rem' }}>{new Date(e.timestamp).toLocaleString()}</td>
                    <td><strong>{e.userName}</strong></td>
                    <td>
                      <span className="badge" style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}>
                        {ACTION_LABELS[e.action] ?? e.action}
                      </span>
                    </td>
                    <td style={{ color: '#cbd5e1', fontSize: '0.9rem' }}>{e.details}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
