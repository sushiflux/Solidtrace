import { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from './App';

interface Project {
  id: number;
  name: string;
  description: string;
  createdAt: string;
  revisionCount: number;
}

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const fetchProjects = async () => {
    const res = await fetch('/api/projects');
    if (res.ok) setProjects(await res.json());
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

  return (
    <div className="container flex-column">
      <div className="flex-between">
        <div>
          <h1>Dashboard</h1>
          <p>Willkommen zurück, {user?.fullName}</p>
        </div>
        {(user?.roles.includes('Admin') || user?.roles.includes('Editor')) && (
          <button onClick={() => setShowModal(true)}>+ Neues Projekt</button>
        )}
      </div>

      <div className="glass-panel">
        {projects.length === 0 ? (
          <div className="text-center" style={{ padding: '2rem' }}>
            <p>Noch keine Projekte angelegt.</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Projektname</th>
                <th>Beschreibung</th>
                <th>Erstellt am</th>
                <th>Revisionen</th>
                <th>Aktion</th>
              </tr>
            </thead>
            <tbody>
              {projects.map(p => (
                <tr key={p.id}>
                  <td>#{p.id}</td>
                  <td><strong>{p.name}</strong></td>
                  <td>{p.description}</td>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td><span className="badge success">{p.revisionCount} Historisiert</span></td>
                  <td>
                    <Link to={`/project/${p.id}`}>
                      <button className="secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>Öffnen</button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div className="glass-panel flex-column" style={{ width: '400px' }}>
            <h2>Neues Projekt</h2>
            <form onSubmit={handleCreate} className="flex-column">
              <input placeholder="Projektname (z.B. Firewall Core)" value={name} onChange={e => setName(e.target.value)} required />
              <textarea placeholder="Beschreibung..." value={desc} onChange={e => setDesc(e.target.value)} required rows={3} />
              <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="secondary" onClick={() => setShowModal(false)}>Abbrechen</button>
                <button type="submit">Erstellen</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
