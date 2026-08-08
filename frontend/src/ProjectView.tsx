import { useState, useEffect, useContext } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AuthContext } from './App';

interface RevisionMedia {
  fileName: string;
  filePath: string;
  mediaType: string;
}

interface RevisionEntry {
  badge: string;
  text: string;
  media: RevisionMedia[];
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
}

const BADGES = ['New', 'Change', 'Update', 'Fix', 'Broken', 'Feature', 'Security'];

export default function ProjectView() {
  const { id } = useParams();
  const { user } = useContext(AuthContext);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [showModal, setShowModal] = useState(false);
  
  // Form State
  const [reason, setReason] = useState('');
  const [deviceOrIP, setDeviceOrIP] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [entries, setEntries] = useState<RevisionEntry[]>([]);
  const [uploading, setUploading] = useState(false);

  const nextVersion = revisions.length > 0 && revisions[0].version 
    ? (parseFloat(revisions[0].version) + 0.1).toFixed(1)
    : "1.0";

  const fetchHistory = async () => {
    const res = await fetch(`/api/projects/${id}/revisions/history`);
    if (res.ok) setRevisions(await res.json());
  };

  useEffect(() => {
    fetchHistory();
  }, [id]);

  const handleRemoveEntry = (index: number) => {
    setEntries(entries.filter((_, i) => i !== index));
  };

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

    const payload = {
      oldValue: '',
      newValue: '',
      reason,
      deviceOrIP,
      approvedBy,
      entries
    };

    const res = await fetch(`/api/projects/${id}/revisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (res.ok) {
      setShowModal(false);
      setReason('');
      setDeviceOrIP('');
      setApprovedBy('');
      setEntries([]);
      fetchHistory();
    }
  };

  return (
    <div className="container flex-column">
      <div className="flex-between">
        <div>
          <Link to="/" style={{ color: '#3b82f6', textDecoration: 'none', fontSize: '0.9rem', marginBottom: '0.5rem', display: 'inline-block' }}>&larr; Zurück zum Dashboard</Link>
          <h1>Projekt #{id} Historie</h1>
          <p>Lückenloses Audit-Log (Blockchain-Prinzip)</p>
        </div>
        {(user?.roles.includes('Admin') || user?.roles.includes('Editor')) && (
          <button onClick={() => setShowModal(true)}>+ Neue Revision</button>
        )}
      </div>

      <div className="timeline-container">
        {revisions.length === 0 ? (
          <div className="glass-panel text-center"><p>Noch keine Revisionen dokumentiert.</p></div>
        ) : (
          revisions.map(r => (
            <div key={r.id} className={`timeline-item ${r.isHistorized ? 'historized' : ''}`}>
              <div className="glass-panel revision-card" style={{ opacity: r.isHistorized ? 0.6 : 1, margin: 0 }}>
                <div className="revision-header">
                  <div>
                    <span className="revision-version">v{r.version || '1.0'}</span>
                    {r.isHistorized ? (
                      <span className="badge danger" style={{ marginLeft: '1rem' }}>Archiviert</span>
                    ) : (
                      <span className="badge success" style={{ marginLeft: '1rem' }}>Aktuell</span>
                    )}
                  </div>
                  <div className="revision-meta">
                    {new Date(r.timestamp).toLocaleString()} <br/>
                    {r.executedBy}
                  </div>
                </div>

                <div className="revision-entries">
                  {r.entries && r.entries.length > 0 ? (
                    r.entries.map((entry, idx) => (
                      <div key={idx} className="revision-entry">
                        <div>
                          <span className={`badge badge-${entry.badge.toLowerCase()}`}>{entry.badge}</span>
                        </div>
                        <div className="revision-entry-content">
                          <div className="revision-entry-text">{entry.text}</div>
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

                <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--glass-border)', fontSize: '0.85rem', color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <strong>Grund:</strong> {r.reason} | <strong>Freigabe:</strong> {r.approvedBy} | <strong>Gerät/IP:</strong> {r.deviceOrIP}
                  </div>
                  <div className="hash-text" title={`Previous: ${r.previousHash}`}>
                    Hash: {r.currentHash.substring(0, 12)}...
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 50, padding: '2rem' }}>
          <div className="glass-panel flex-column" style={{ width: '100%', height: '100%', overflowY: 'auto', margin: '0 auto', maxWidth: '1400px' }}>
            <div className="flex-between">
              <h2>Revision v{nextVersion} erfassen</h2>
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
                         onClick={() => setEntries([...entries, { badge: b, text: '', media: [] }])}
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
                    <div key={index} style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100px', flexShrink: 0 }}>
                        <span className={`badge badge-${entry.badge.toLowerCase()}`} style={{ textAlign: 'center' }}>{entry.badge}</span>
                        <button type="button" style={{ background: 'transparent', color: '#fca5a5', padding: '0', fontSize: '0.75rem', textAlign: 'center', cursor: 'pointer' }} onClick={() => handleRemoveEntry(index)}>✕ Entfernen</button>
                      </div>
                      
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <textarea 
                          placeholder={`${entry.badge} Beschreibung...`} 
                          value={entry.text} 
                          onChange={e => updateEntry(index, 'text', e.target.value)} 
                          required 
                          rows={2} 
                          style={{ background: 'rgba(0,0,0,0.3)', border: 'none', fontSize: '0.9rem', resize: 'vertical' }}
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
                <input placeholder="Begründung (z.B. Ticket #123)" value={reason} onChange={e => setReason(e.target.value)} required />
                <input placeholder="Genehmigt durch (z.B. IT-Leitung)" value={approvedBy} onChange={e => setApprovedBy(e.target.value)} required />
                <input placeholder="Betroffenes Gerät / IP (z.B. Firewall 192.168.1.1)" value={deviceOrIP} onChange={e => setDeviceOrIP(e.target.value)} required />
                
                <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                  <button type="button" className="secondary" onClick={() => setShowModal(false)}>Abbrechen</button>
                  <button type="submit" disabled={uploading}>Versiegeln & Speichern</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
