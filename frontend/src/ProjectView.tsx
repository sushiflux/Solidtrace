import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import RichTextEditor from './RichTextEditor';
import { sanitizeHtml } from './sanitizeHtml';

interface RevisionMedia {
  fileName: string;
  filePath: string;
  mediaType: string;
}

interface RevisionEntry {
  badge: string;
  text: string;
  media: RevisionMedia[];
  isRemoved: boolean;
}

interface Revision {
  id: number;
  version: string;
  oldValue: string;
  newValue: string;
  reason: string;
  deviceOrIP: string;
  timestamp: string;
  approvedBy: string;
  executedBy: string;
  previousHash: string;
  currentHash: string;
  isHistorized: boolean;
  entries: RevisionEntry[];
  isValid: boolean;
  replacesRevisionId: number | null;
}

interface ProjectMeta {
  id: number;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  isOwner: boolean;
  canRead: boolean;
  canWrite: boolean;
  myRole: 'Owner' | 'Editor' | 'Viewer' | null;
  hasPendingRequest: boolean;
}

const BADGES = ['New', 'Change', 'Update', 'Fix', 'Broken', 'Feature', 'Security'];

export default function ProjectView() {
  const { id } = useParams();
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [projectMeta, setProjectMeta] = useState<ProjectMeta | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [requestingRole, setRequestingRole] = useState(false);

  // Form State
  const [entries, setEntries] = useState<RevisionEntry[]>([]);
  const [uploading, setUploading] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [search, setSearch] = useState('');
  const [badgeFilter, setBadgeFilter] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [replacesRevisionId, setReplacesRevisionId] = useState<number | null>(null);
  const projectName = projectMeta?.name ?? `Projekt #${id}`;

  const filteredRevisions = revisions.filter(r => {
    const q = search.trim().toLowerCase();
    if (q) {
      const matchesText = `v${r.version}`.toLowerCase().includes(q)
        || r.executedBy.toLowerCase().includes(q)
        || r.entries.some(entry =>
          entry.badge.toLowerCase().includes(q) ||
          entry.text.replace(/<[^>]*>/g, ' ').toLowerCase().includes(q)
        );
      if (!matchesText) return false;
    }

    if (badgeFilter.length > 0 && !r.entries.some(entry => badgeFilter.includes(entry.badge))) return false;

    const ts = new Date(r.timestamp).getTime();
    if (dateFrom && ts < new Date(dateFrom).getTime()) return false;
    if (dateTo && ts > new Date(dateTo).getTime() + 24 * 60 * 60 * 1000 - 1) return false;

    return true;
  });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 140);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const nextVersion = revisions.length > 0 && revisions[0].version 
    ? (parseFloat(revisions[0].version) + 0.1).toFixed(1)
    : "1.0";

  const fetchHistory = async () => {
    const res = await fetch(`/api/projects/${id}/revisions/history`);
    if (res.ok) setRevisions(await res.json());
  };

  const fetchProjectDetails = async () => {
    const res = await fetch(`/api/projects/${id}`);
    if (res.ok) setProjectMeta(await res.json());
  };

  useEffect(() => {
    fetchProjectDetails();
  }, [id]);

  // Revisionen erst laden, wenn feststeht, dass Lesezugriff besteht - sonst wuerde ein
  // 403 vom Backend nur eine leere Liste erzeugen, ohne dass der Nutzer versteht warum.
  useEffect(() => {
    if (projectMeta?.canRead) fetchHistory();
  }, [id, projectMeta?.canRead]);

  const requestAccess = async (role: 'Viewer' | 'Editor') => {
    setRequestingRole(true);
    try {
      const res = await fetch(`/api/access/projects/${id}/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
      if (res.ok) {
        fetchProjectDetails();
      } else {
        const msg = await res.text();
        alert(msg || 'Anfrage konnte nicht gesendet werden.');
      }
    } finally {
      setRequestingRole(false);
    }
  };

  const handleRemoveEntry = (index: number) => {
    setEntries(entries.filter((_, i) => i !== index));
  };

  const openNewRevisionModal = () => {
    setReplacesRevisionId(null);
    setEntries([]);
    setShowModal(true);
  };

  // Kopiert alle Eintraege der zu ersetzenden Revision 1:1 in das Formular. Der Nutzer kann
  // einzelne Eintraege zusaetzlich als "entfernt" markieren (Checkbox unten) - beim Speichern
  // entsteht daraus eine ganz normale neue Revision, die per replacesRevisionId auf die alte
  // verweist. Die alte Revision selbst wird dabei nicht angefasst.
  const openReplaceModal = (rev: Revision) => {
    setReplacesRevisionId(rev.id);
    setEntries(rev.entries.map(e => ({
      badge: e.badge,
      text: e.text,
      media: [...e.media],
      isRemoved: e.isRemoved
    })));
    setShowModal(true);
  };

  const toggleEntryRemoved = (index: number) => {
    updateEntry(index, 'isRemoved', !entries[index].isRemoved);
  };

  const toggleBadgeFilter = (badge: string) => {
    setBadgeFilter(prev => prev.includes(badge) ? prev.filter(b => b !== badge) : [...prev, badge]);
  };

  const replacedByMap = revisions.reduce<Record<number, Revision[]>>((acc, r) => {
    if (r.replacesRevisionId != null) {
      (acc[r.replacesRevisionId] ||= []).push(r);
    }
    return acc;
  }, {});

  const updateEntry = (index: number, field: string, value: any) => {
    const newEntries = [...entries];
    newEntries[index] = { ...newEntries[index], [field]: value };
    setEntries(newEntries);
  };

  const handleFileUpload = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    
    const formData = new FormData();
    formData.append('file', file);
    
    setUploading(true);
    try {
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData
      });
      
      if (res.ok) {
        const data = await res.json();
        const newEntries = [...entries];
        newEntries[index].media.push({
          fileName: data.originalName,
          filePath: data.url,
          mediaType: data.mediaType
        });
        setEntries(newEntries);
      } else {
        alert('Upload failed');
      }
    } catch (err) {
      alert('Error uploading file');
    } finally {
      setUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entries.length === 0) {
      alert('Bitte fügen Sie mindestens eine Änderung (Badge + Text) hinzu.');
      return;
    }
    const hasEmptyText = entries.some(entry => entry.text.replace(/<[^>]*>/g, '').trim() === '');
    if (hasEmptyText) {
      alert('Bitte füllen Sie den Text für jede Änderung aus.');
      return;
    }

    const payload = {
      oldValue: '',
      newValue: '',
      entries,
      replacesRevisionId
    };

    const res = await fetch(`/api/projects/${id}/revisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      setShowModal(false);
      setEntries([]);
      setReplacesRevisionId(null);
      fetchHistory();
    }
  };

  if (!projectMeta) {
    return <div className="container flex-column"><p style={{ color: '#94a3b8' }}>Lädt...</p></div>;
  }

  if (!projectMeta.canRead) {
    return (
      <div className="container flex-column">
        <div className="glass-panel flex-column" style={{ padding: '3rem', alignItems: 'center', textAlign: 'center', maxWidth: '480px', margin: '4rem auto' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>{projectMeta.name}</h1>
          <p style={{ color: '#94a3b8', marginBottom: '0.25rem' }}>Owner: {projectMeta.ownerName}</p>
          <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '2rem' }}>Du hast noch keinen Zugriff auf dieses Projekt.</p>
          {projectMeta.hasPendingRequest ? (
            <span className="badge" style={{ background: 'rgba(251, 191, 36, 0.15)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.3)' }}>
              Anfrage gesendet – wartet auf Freigabe durch den Owner
            </span>
          ) : (
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button type="button" className="secondary" disabled={requestingRole} onClick={() => requestAccess('Viewer')}>Lesezugriff anfragen</button>
              <button type="button" disabled={requestingRole} onClick={() => requestAccess('Editor')}>Schreibzugriff anfragen</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container flex-column">
      {/* Dynamic Island Floating Header */}
      <div style={{
        position: 'fixed',
        top: '95px',
        left: '50%',
        transform: `translate(-50%, ${scrolled ? '0' : '-100px'})`,
        opacity: scrolled ? 1 : 0,
        pointerEvents: scrolled ? 'auto' : 'none',
        transition: 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        zIndex: 50,
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '2rem',
        padding: '0.4rem 0.4rem 0.4rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        gap: '2rem',
        boxShadow: '0 10px 40px rgba(0,0,0,0.5)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <strong style={{ fontSize: '0.95rem', letterSpacing: '0.02em' }}>{projectName}</strong>
        </div>
        {projectMeta?.canWrite && (
          <button onClick={openNewRevisionModal} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 1.25rem', fontSize: '0.85rem', borderRadius: '2rem', margin: 0 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Neue Revision
          </button>
        )}
      </div>

      <div className="flex-between">
        <div>
          <h1 style={{ margin: 0, fontSize: '2rem' }}>{projectName} <span style={{ color: '#64748b', fontSize: '0.5em', fontWeight: 400 }}>Historie</span></h1>
          <p style={{ margin: '0.25rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>Owner: {projectMeta.ownerName}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          {!projectMeta.isOwner && !projectMeta.canWrite && (
            projectMeta.hasPendingRequest ? (
              <span className="badge" style={{ background: 'rgba(251, 191, 36, 0.15)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.3)' }}>Anfrage läuft</span>
            ) : (
              <button type="button" className="secondary" disabled={requestingRole} onClick={() => requestAccess('Editor')}>Schreibrechte anfragen</button>
            )
          )}
          {projectMeta.canWrite && (
            <button onClick={openNewRevisionModal} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              Neue Revision
            </button>
          )}
        </div>
      </div>

      {revisions.length > 0 && (
        <div className="glass-panel" style={{ margin: '1.5rem 0 1rem', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Top Row: Search & Dates */}
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '250px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                placeholder="Revisionen durchsuchen (Version, Text, Bearbeiter)..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem 0.55rem 2.25rem', fontSize: '0.9rem' }}
              />
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.03)', padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Von</span>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ padding: '0.25rem', fontSize: '0.85rem', background: 'transparent', border: 'none', color: '#f8fafc', outline: 'none' }} />
              <span style={{ color: '#64748b' }}>-</span>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Bis</span>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ padding: '0.25rem', fontSize: '0.85rem', background: 'transparent', border: 'none', color: '#f8fafc', outline: 'none' }} />
            </div>

            {(search || badgeFilter.length > 0 || dateFrom || dateTo) && (
              <button
                type="button"
                className="secondary"
                onClick={() => { setSearch(''); setBadgeFilter([]); setDateFrom(''); setDateTo(''); }}
                style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
              >
                Zurücksetzen
              </button>
            )}
          </div>

          {/* Bottom Row: Badges */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8', marginRight: '0.5rem' }}>Nach Kategorien filtern:</span>
            {BADGES.map(b => (
              <button
                key={b}
                type="button"
                className={`badge badge-${b.toLowerCase()}`}
                onClick={() => toggleBadgeFilter(b)}
                style={{
                  cursor: 'pointer',
                  padding: '0.25rem 0.6rem',
                  background: badgeFilter.includes(b) ? undefined : 'transparent',
                  opacity: badgeFilter.length === 0 || badgeFilter.includes(b) ? 1 : 0.4,
                  border: badgeFilter.includes(b) ? '1px solid rgba(255,255,255,0.4)' : undefined,
                  transition: 'all 0.2s'
                }}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="timeline-container">
        {revisions.length === 0 ? (
          <div className="glass-panel text-center"><p>Noch keine Revisionen dokumentiert.</p></div>
        ) : filteredRevisions.length === 0 ? (
          <div className="glass-panel text-center"><p>Keine Revisionen gefunden für "{search}".</p></div>
        ) : (
          filteredRevisions.map(r => (
            <div key={r.id} className={`timeline-item ${r.isHistorized ? 'historized' : ''}`}>
              <div className="glass-panel revision-card" style={{ margin: 0 }}>
                <div className="revision-header">
                  <div>
                    <span
                      className="revision-version"
                      title={r.currentHash}
                    >
                      v{r.version || '1.0'}
                      <span style={{ 
                        color: 'rgba(255, 255, 255, 0.18)', 
                        textShadow: '0 1px 1px rgba(255,255,255,0.1), 0 -1px 1px rgba(0,0,0,0.8)', 
                        marginLeft: '0.6em',
                        fontSize: '0.85em',
                        fontFamily: 'monospace',
                        fontWeight: 800,
                        letterSpacing: '1px'
                      }}>
                        | {r.currentHash.substring(0, 7)}
                      </span>
                    </span>
                  </div>
                  <div className="revision-meta">
                    {new Date(r.timestamp).toLocaleString()} <br/>
                    {r.executedBy}
                  </div>
                </div>

                {(r.replacesRevisionId != null || replacedByMap[r.id]) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', margin: '0.5rem 0 0.75rem' }}>
                    {r.replacesRevisionId != null && (() => {
                      const target = revisions.find(rv => rv.id === r.replacesRevisionId);
                      return (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', color: '#94a3b8', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', borderRadius: '0.375rem', padding: '0.2rem 0.6rem' }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                          ersetzt Revision v{target?.version ?? r.replacesRevisionId}{target && ` | ${target.currentHash.substring(0, 7)}`}
                        </span>
                      );
                    })()}
                    {replacedByMap[r.id]?.map(rv => (
                      <span key={rv.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', color: '#94a3b8', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', borderRadius: '0.375rem', padding: '0.2rem 0.6rem' }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                        ersetzt durch Revision v{rv.version} | {rv.currentHash.substring(0, 7)}
                      </span>
                    ))}
                  </div>
                )}

                <div className="revision-entries">
                  {r.entries && r.entries.length > 0 ? (
                    r.entries.map((entry, idx) => (
                      <div key={idx} className="revision-entry" style={entry.isRemoved ? { opacity: 0.55 } : undefined}>
                        <div>
                          <span 
                            className={`badge badge-${entry.badge.toLowerCase()}`}
                            style={entry.isRemoved ? { textDecoration: 'line-through', filter: 'grayscale(1)', opacity: 0.5 } : undefined}
                          >
                            {entry.badge}
                          </span>
                        </div>
                        <div className="revision-entry-content">
                          <div className="revision-entry-text" style={entry.isRemoved ? { textDecoration: 'line-through' } : undefined} dangerouslySetInnerHTML={{ __html: sanitizeHtml(entry.text) }} />
                          {entry.media && entry.media.length > 0 && (
                            <div className="revision-media-list">
                              {entry.media.map((m, midx) => (
                                <a key={midx} href={m.filePath} target="_blank" rel="noreferrer" className="revision-media-item">
                                  {m.mediaType === 'Video' ? '🎥' : '📷'} {m.fileName}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    // Fallback for old revisions that only have OldValue / NewValue
                    <div className="revision-entry">
                       <div className="revision-entry-content">
                          <div className="revision-entry-text">
                            <s style={{ color: '#ef4444' }}>{r.oldValue}</s><br/>
                            <span style={{ color: '#10b981' }}>{r.newValue}</span>
                          </div>
                       </div>
                    </div>
                  )}
                </div>

                {!r.isValid && (
                  <div style={{ marginTop: '1rem', padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: '0.375rem', color: '#f87171', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    ⚠ Manipulation erkannt — diese Revision stimmt nicht mehr mit ihrem gespeicherten Hash überein
                  </div>
                )}

                {projectMeta?.canWrite && (
                  <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="secondary" style={{ fontSize: '0.8rem', padding: '0.4rem 0.9rem' }} onClick={() => openReplaceModal(r)}>
                      Ersetzen
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 50, padding: '2rem' }}>
          <div className="glass-panel flex-column" style={{ width: '100%', height: '100%', overflowY: 'auto', margin: '0 auto', maxWidth: '1400px' }}>
            <div className="flex-between">
              <div>
                <h2 style={{ margin: 0 }}>Revision v{nextVersion} erfassen</h2>
                {replacesRevisionId != null && (
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
                    Ersetzt Revision v{revisions.find(rv => rv.id === replacesRevisionId)?.version ?? replacesRevisionId} — als entfernt markierte Einträge werden in der neuen Revision durchgestrichen dargestellt.
                  </p>
                )}
              </div>
              <button type="button" style={{ background: 'transparent', color: '#94a3b8', fontSize: '1.5rem', padding: '0' }} onClick={() => setShowModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSubmit} className="flex-column" style={{ flex: 1 }}>
              
              <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1.5rem', borderRadius: '0.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                   <span style={{ fontSize: '0.9rem', color: '#94a3b8', fontWeight: 500 }}>Welche Art von Änderung? (Klicken zum Hinzufügen)</span>
                   <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                     {BADGES.map(b => (
                       <button 
                         key={b} 
                         type="button" 
                         className={`badge badge-${b.toLowerCase()}`}
                         style={{ cursor: 'pointer', background: 'transparent', padding: '0.5rem 1rem', fontSize: '0.85rem', transition: 'all 0.2s' }} 
                         onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                         onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                         onClick={() => setEntries([...entries, { badge: b, text: '', media: [], isRemoved: false }])}
                       >
                         + {b}
                       </button>
                     ))}
                   </div>
                </div>

                <div className="flex-column" style={{ gap: '1rem' }}>
                  {entries.length === 0 && (
                     <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', border: '1px dashed var(--glass-border)', borderRadius: '0.5rem' }}>
                        Wählen Sie oben ein Badge aus, um eine Änderung zu dokumentieren.
                     </div>
                  )}
                  {entries.map((entry, index) => (
                    <div key={index} style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', opacity: entry.isRemoved ? 0.6 : 1 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100px', flexShrink: 0 }}>
                        <span className={`badge badge-${entry.badge.toLowerCase()}`} style={{ textAlign: 'center', textDecoration: entry.isRemoved ? 'line-through' : undefined }}>{entry.badge}</span>
                        {replacesRevisionId != null ? (
                          // Im Ersetzen-Modus wandert 1:1 alles in die neue Revision - "Entfernen"
                          // darf hier nur bedeuten "als geloescht markieren" (durchgestrichen),
                          // niemals den Eintrag tatsaechlich aus dem Formular verschwinden lassen.
                          <button type="button" style={{ background: 'transparent', color: entry.isRemoved ? '#94a3b8' : '#fca5a5', padding: '0', fontSize: '0.75rem', textAlign: 'center', cursor: 'pointer' }} onClick={() => toggleEntryRemoved(index)}>
                            {entry.isRemoved ? '↺ Wiederherstellen' : '✕ Entfernen'}
                          </button>
                        ) : (
                          <button type="button" style={{ background: 'transparent', color: '#fca5a5', padding: '0', fontSize: '0.75rem', textAlign: 'center', cursor: 'pointer' }} onClick={() => handleRemoveEntry(index)}>✕ Entfernen</button>
                        )}
                      </div>

                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <RichTextEditor
                          placeholder={`${entry.badge} Beschreibung...`}
                          value={entry.text}
                          onChange={html => updateEntry(index, 'text', html)}
                        />

                        <div className="flex-row">
                          <label style={{ cursor: 'pointer', fontSize: '0.85rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ background: 'rgba(255,255,255,0.1)', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', color: 'white' }}>📎 Datei anfügen</span>
                            <input type="file" accept=".png,.jpg,.jpeg,.mp4,.mkv" style={{ display: 'none' }} onChange={(e) => handleFileUpload(index, e)} disabled={uploading} />
                          </label>
                          {uploading && <span style={{ fontSize: '0.8rem', color: '#3b82f6' }}>Lädt hoch...</span>}
                        </div>
                        
                        {entry.media.length > 0 && (
                          <div className="revision-media-list">
                            {entry.media.map((m, midx) => (
                              <span key={midx} className="revision-media-item">
                                {m.mediaType === 'Video' ? '🎥' : '📷'} {m.fileName}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                  <button type="button" className="secondary" onClick={() => setShowModal(false)}>Abbrechen</button>
                  <button type="submit" disabled={uploading} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                    Speichern
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
