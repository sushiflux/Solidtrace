import { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from './App';
import ProjectAccessPanel from './ProjectAccessPanel';

interface Project {
  id: number;
  name: string;
  description: string;
  createdAt: string;
  revisionCount: number;
  ownerId: string;
  ownerName: string;
  myRole: 'Owner' | 'Editor' | 'Viewer' | null;
  hasAccess: boolean;
  isActive: boolean;
}

function AccessBadge({ project }: { project: Project }) {
  if (!project.hasAccess) {
    return <span className="badge" style={{ background: 'rgba(255,255,255,0.05)', color: '#64748b', border: '1px solid var(--glass-border)' }}>Kein Zugriff</span>;
  }
  const label = project.myRole === 'Owner' ? 'Owner' : project.myRole === 'Editor' ? 'Editor' : 'Viewer';
  const color = project.myRole === 'Owner' ? '#6ee7b7' : project.myRole === 'Editor' ? '#93c5fd' : '#94a3b8';
  return <span className="badge" style={{ background: 'rgba(255,255,255,0.05)', color, border: '1px solid var(--glass-border)' }}>{label}</span>;
}

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [editProject, setEditProject] = useState<{id: number, oldName: string} | null>(null);
  const [editName, setEditName] = useState('');
  const [accessPanelProject, setAccessPanelProject] = useState<{ id: number, ownerName: string } | null>(null);
  const [onlyAccessible, setOnlyAccessible] = useState(true);
  const [showInactive, setShowInactive] = useState(false);

  const filteredProjects = projects
    .filter(p => !onlyAccessible || p.hasAccess)
    .filter(p => showInactive || p.isActive)
    .filter(p => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || String(p.id).includes(q);
    })
    .sort((a, b) => sortOrder === 'asc' ? a.name.localeCompare(b.name, 'de') : b.name.localeCompare(a.name, 'de'));

  // includeInactive=true wird vom Backend ohnehin nur fuer Projekte beruecksichtigt, die der
  // aktuelle User besitzt oder als Admin sieht - fuer alle anderen bleiben deaktivierte Projekte
  // unsichtbar. showInactive ist hier nur die lokale Sichtbarkeits-Praeferenz innerhalb dessen.
  const fetchProjects = async () => {
    const res = await fetch('/api/projects?includeInactive=true');
    if (res.ok) setProjects(await res.json());
  };

  const toggleProjectActive = async (project: Project) => {
    const nextActive = !project.isActive;
    if (!nextActive && !window.confirm(`"${project.name}" wirklich deaktivieren? Das Projekt verschwindet dann aus der Standardansicht und der Suche.`)) return;
    const res = await fetch(`/api/projects/${project.id}/active`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: nextActive })
    });
    if (res.ok) fetchProjects();
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description: desc })
    });
    if (res.ok) {
      setShowModal(false);
      setName('');
      setDesc('');
      fetchProjects();
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProject || !editName || editName === editProject.oldName) {
      setEditProject(null);
      return;
    }

    const res = await fetch(`/api/projects/${editProject.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ Name: editName })
    });

    if (res.ok) {
      setEditProject(null);
      fetchProjects();
    } else {
      alert("Fehler beim Umbenennen des Projekts.");
    }
  };

  return (
    <div className="container flex-column">
      <div className="flex-between" style={{ marginBottom: '2rem' }}>
        <div>
          <h1>Dashboard</h1>
          <p>Willkommen zurück, {user?.fullName}</p>
        </div>
        <div className="flex-row" style={{ gap: '1rem', alignItems: 'center' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: '0.75rem', pointerEvents: 'none' }}>
              <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              type="text"
              placeholder="Projekte durchsuchen..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ width: '220px', padding: '0.55rem 0.75rem 0.55rem 2.25rem', fontSize: '0.9rem' }}
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyAccessible(v => !v)}
            style={{
              padding: '0.5rem 0.9rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem',
              background: onlyAccessible ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
              color: onlyAccessible ? '#60a5fa' : '#94a3b8',
              border: `1px solid ${onlyAccessible ? 'rgba(59, 130, 246, 0.4)' : 'var(--glass-border)'}`,
              borderRadius: '0.5rem', cursor: 'pointer', transition: 'all 0.2s'
            }}
            title="Nur Projekte anzeigen, auf die ich Zugriff habe"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
            Nur mit Zugriff
          </button>
          <button
            type="button"
            onClick={() => setShowInactive(v => !v)}
            style={{
              padding: '0.5rem 0.9rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem',
              background: showInactive ? 'rgba(148, 163, 184, 0.15)' : 'transparent',
              color: showInactive ? '#cbd5e1' : '#94a3b8',
              border: `1px solid ${showInactive ? 'rgba(148, 163, 184, 0.4)' : 'var(--glass-border)'}`,
              borderRadius: '0.5rem', cursor: 'pointer', transition: 'all 0.2s'
            }}
            title="Auch deaktivierte Projekte anzeigen (nur eigene bzw. als Admin)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
            Deaktivierte anzeigen
          </button>
          <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem', padding: '0.25rem' }}>
            <button
              type="button"
              style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', borderRadius: '0.25rem', color: sortOrder === 'asc' ? '#3b82f6' : 'white', cursor: 'pointer', transition: 'all 0.2s', fontWeight: sortOrder === 'asc' ? 'bold' : 'normal' }}
              onClick={() => setSortOrder('asc')}
              title="Nach Projektname A-Z sortieren"
            >
              A-Z
            </button>
            <button
              type="button"
              style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', borderRadius: '0.25rem', color: sortOrder === 'desc' ? '#3b82f6' : 'white', cursor: 'pointer', transition: 'all 0.2s', fontWeight: sortOrder === 'desc' ? 'bold' : 'normal' }}
              onClick={() => setSortOrder('desc')}
              title="Nach Projektname Z-A sortieren"
            >
              Z-A
            </button>
          </div>
          <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem', padding: '0.25rem' }}>
            <button
              type="button"
              style={{ padding: '0.4rem 0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', borderRadius: '0.25rem', color: viewMode === 'list' ? '#3b82f6' : 'white', cursor: 'pointer', transition: 'all 0.2s' }}
              onClick={() => setViewMode('list')}
              title="Listenansicht"
            >
              <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <button
              type="button"
              style={{ padding: '0.4rem 0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', borderRadius: '0.25rem', color: viewMode === 'grid' ? '#3b82f6' : 'white', cursor: 'pointer', transition: 'all 0.2s' }}
              onClick={() => setViewMode('grid')}
              title="Kachelansicht"
            >
              <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
            </button>
          </div>
          <button onClick={() => setShowModal(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Neues Projekt
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="glass-panel text-center" style={{ padding: '2rem' }}>
          <p>Noch keine Projekte angelegt.</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="glass-panel text-center" style={{ padding: '2rem' }}>
          <p>
            {search
              ? `Keine Projekte gefunden für "${search}".`
              : 'Keine Projekte gefunden, auf die du Zugriff hast.'}
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="glass-panel">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Projektname</th>
                <th style={{ textAlign: 'center' }}>Erstellt am</th>
                <th style={{ textAlign: 'center' }}>Revisionen</th>
                <th style={{ textAlign: 'center' }}>Zugriff</th>
                <th style={{ textAlign: 'right' }}>Aktion</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map(p => (
                <tr key={p.id} style={{ opacity: p.isActive ? 1 : 0.55 }}>
                  <td style={{ textAlign: 'left' }}>
                    <strong>{p.name}</strong>
                    {!p.isActive && <span className="badge" style={{ marginLeft: '0.5rem', background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: '1px solid rgba(148, 163, 184, 0.3)' }}>Deaktiviert</span>}
                  </td>
                  <td style={{ textAlign: 'center' }}>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td style={{ textAlign: 'center' }}><span className="badge" style={{ background: 'rgba(255,255,255,0.05)', color: '#94a3b8', border: '1px solid var(--glass-border)' }}>{p.revisionCount} Änderungen</span></td>
                  <td style={{ textAlign: 'center' }}><AccessBadge project={p} /></td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                      {(p.myRole === 'Owner' || p.myRole === 'Editor' || user?.roles?.includes('Admin')) && (
                        <button
                          className="secondary"
                          title="Projekt umbenennen"
                          onClick={() => { setEditProject({ id: p.id, oldName: p.name }); setEditName(p.name); }}
                          style={{ padding: '0.5rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        </button>
                      )}
                      {(p.myRole === 'Owner' || user?.roles?.includes('Admin')) && (
                        <button
                          className="secondary"
                          title="Zugriffsrechte verwalten"
                          onClick={() => setAccessPanelProject({ id: p.id, ownerName: p.ownerName })}
                          style={{ padding: '0.5rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                        </button>
                      )}
                      {(p.myRole === 'Owner' || user?.roles?.includes('Admin')) && (
                        <button
                          className="secondary"
                          title={p.isActive ? 'Projekt deaktivieren' : 'Projekt reaktivieren'}
                          onClick={() => toggleProjectActive(p)}
                          style={{ padding: '0.5rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: p.isActive ? '#fca5a5' : '#6ee7b7' }}
                        >
                          {p.isActive ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                          ) : (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                          )}
                        </button>
                      )}
                      <Link to={`/project/${p.id}`}>
                        <button
                          className="secondary"
                          title="Öffnen"
                          style={{ padding: '0.5rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                        </button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.5rem' }}>
          {filteredProjects.map(p => (
            <div key={p.id} className="glass-panel flex-column" style={{ padding: '1.5rem', transition: 'transform 0.2s', cursor: 'default', opacity: p.isActive ? 1 : 0.55 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem' }}>{p.name}</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-end' }}>
                  <AccessBadge project={p} />
                  {!p.isActive && <span className="badge" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: '1px solid rgba(148, 163, 184, 0.3)' }}>Deaktiviert</span>}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>{p.revisionCount} Änderungen</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {(p.myRole === 'Owner' || user?.roles?.includes('Admin')) && (
                    <button
                      className="secondary"
                      title="Zugriffsrechte verwalten"
                      onClick={() => setAccessPanelProject({ id: p.id, ownerName: p.ownerName })}
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                    </button>
                  )}
                  {(p.myRole === 'Owner' || user?.roles?.includes('Admin')) && (
                    <button
                      className="secondary"
                      title={p.isActive ? 'Projekt deaktivieren' : 'Projekt reaktivieren'}
                      onClick={() => toggleProjectActive(p)}
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: p.isActive ? '#fca5a5' : '#6ee7b7' }}
                    >
                      {p.isActive ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                      )}
                    </button>
                  )}
                  <Link to={`/project/${p.id}`}>
                    <button
                      className="secondary"
                      title="Öffnen"
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                    </button>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {accessPanelProject && (
        <ProjectAccessPanel
          projectId={accessPanelProject.id}
          ownerName={accessPanelProject.ownerName}
          onClose={() => { setAccessPanelProject(null); fetchProjects(); }}
        />
      )}

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel flex-column" style={{ width: '400px' }}>
            <h2>Neues Projekt</h2>
            <form onSubmit={handleCreate} className="flex-column">
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>Projektname <span style={{ color: '#ef4444' }}>*</span></label>
                <input style={{ width: '100%', marginBottom: '1rem' }} placeholder="Projektname (z.B. Firewall Core)" value={name} onChange={e => setName(e.target.value)} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>Beschreibung <span style={{ color: '#ef4444' }}>*</span></label>
                <textarea style={{ width: '100%' }} placeholder="Beschreibung..." value={desc} onChange={e => setDesc(e.target.value)} required rows={3} />
              </div>
              <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button type="button" className="secondary" onClick={() => setShowModal(false)}>Abbrechen</button>
                <button type="submit">Erstellen</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editProject && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel flex-column" style={{ width: '400px' }}>
            <h2>Projekt umbenennen</h2>
            <form onSubmit={handleEditSubmit} className="flex-column">
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>Neuer Projektname <span style={{ color: '#ef4444' }}>*</span></label>
                <input style={{ width: '100%' }} placeholder="Neuer Projektname" value={editName} onChange={e => setEditName(e.target.value)} required />
              </div>
              <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button type="button" className="secondary" onClick={() => setEditProject(null)}>Abbrechen</button>
                <button type="submit">Speichern</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
