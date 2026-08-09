import React, { useState, useEffect } from 'react';

interface Member {
  userId: string;
  userName: string;
  fullName: string;
  role: 'Viewer' | 'Editor';
}

interface ProjectRow {
  id: number;
  name: string;
  ownerId: string;
  ownerName: string;
  members: Member[];
}

interface PickableUser {
  id: string;
  userName: string;
  fullName: string;
}

type ViewMode = 'projects' | 'users';

export default function AdminProjectAccess() {
  const [viewMode, setViewMode] = useState<ViewMode>('projects');
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [users, setUsers] = useState<PickableUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Projects View State
  const [projectSearch, setProjectSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  // Users View State
  const [userListSearch, setUserListSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Drag & Drop State (User View)
  const [draggedRole, setDraggedRole] = useState<'Editor' | 'Viewer' | null>(null);
  const [dragOverProjectId, setDragOverProjectId] = useState<number | null>(null);
  const [availableProjectSearch, setAvailableProjectSearch] = useState('');

  // Modal State
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'addUser' | 'addProject';
    targetId: number | string | null;
    targetName: string;
    role: 'Owner' | 'Editor' | 'Viewer' | null;
  }>({ isOpen: false, type: 'addUser', targetId: null, targetName: '', role: null });
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | number>(''); 
  const [showDropdown, setShowDropdown] = useState(false);

  const fetchData = async () => {
    const [overviewRes, usersRes] = await Promise.all([
      fetch('/api/access/admin/overview'),
      fetch('/api/access/users')
    ]);
    if (overviewRes.ok) {
      const data: ProjectRow[] = await overviewRes.json();
      setProjects(data);
      if (data.length > 0 && selectedProjectId === null) {
        setSelectedProjectId(data[0].id);
      }
    }
    if (usersRes.ok) {
      const data: PickableUser[] = await usersRes.json();
      setUsers(data);
      if (data.length > 0 && selectedUserId === null) {
        setSelectedUserId(data[0].id);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTransferOwnership = async (projectId: number, newOwnerId: string) => {
    const res = await fetch(`/api/access/projects/${projectId}/owner`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: newOwnerId })
    });
    if (res.ok) fetchData();
    else alert(await res.text() || 'Owner konnte nicht geändert werden.');
  };

  const handleRoleChange = async (projectId: number, userId: string, newRole: string) => {
    const res = await fetch(`/api/access/projects/${projectId}/grant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role: newRole })
    });
    if (res.ok) fetchData();
    else alert(await res.text() || 'Zugriff konnte nicht vergeben werden.');
  };

  const handleRevoke = async (projectId: number, userId: string) => {
    const res = await fetch(`/api/access/projects/${projectId}/members/${userId}`, { method: 'DELETE' });
    if (res.ok) fetchData();
  };

  const openAddUserModal = (projectId: number, projectName: string, role: 'Owner' | 'Editor' | 'Viewer') => {
    setModalState({ isOpen: true, type: 'addUser', targetId: projectId, targetName: projectName, role });
    setSearchQuery('');
    setSelectedItemId('');
  };

  const openAddProjectModal = (userId: string, userName: string, role: 'Editor' | 'Viewer') => {
    setModalState({ isOpen: true, type: 'addProject', targetId: userId, targetName: userName, role });
    setSearchQuery('');
    setSelectedItemId('');
  };

  const closeModal = () => {
    setModalState({ isOpen: false, type: 'addUser', targetId: null, targetName: '', role: null });
    setSearchQuery('');
    setSelectedItemId('');
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState.targetId || !selectedItemId || !modalState.role) return;

    if (modalState.type === 'addUser') {
      const pId = modalState.targetId as number;
      const uId = selectedItemId as string;
      if (modalState.role === 'Owner') await handleTransferOwnership(pId, uId);
      else await handleRoleChange(pId, uId, modalState.role);
    } else {
      const uId = modalState.targetId as string;
      const pId = selectedItemId as number;
      await handleRoleChange(pId, uId, modalState.role);
    }
    closeModal();
  };

  // Shared Modal Filtering
  const filteredModalUsers = users.filter(u => 
    u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) || 
    u.userName.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredModalProjects = projects.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Left Pane Filtering
  const filteredProjects = projects.filter(p => p.name.toLowerCase().includes(projectSearch.toLowerCase()));
  const filteredUsers = users.filter(u => u.fullName.toLowerCase().includes(userListSearch.toLowerCase()) || u.userName.toLowerCase().includes(userListSearch.toLowerCase()));

  // Active Selections
  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const selectedUser = users.find(u => u.id === selectedUserId);

  // Calculations for User View (Assigned vs Available Projects)
  const userProjects = !selectedUser ? [] : projects.map(p => {
    if (p.ownerId === selectedUser.id) return { project: p, role: 'Owner' };
    const member = p.members.find(m => m.userId === selectedUser.id);
    if (member) return { project: p, role: member.role };
    return null;
  }).filter(x => x !== null) as { project: ProjectRow, role: string }[];
  
  const userProjectIds = new Set(userProjects.map(up => up.project.id));
  const availableProjects = projects.filter(p => !userProjectIds.has(p.id));
  const filteredAvailableProjects = availableProjects.filter(p => p.name.toLowerCase().includes(availableProjectSearch.toLowerCase()));


  if (loading) {
    return <div className="container flex-column"><p style={{ color: '#94a3b8' }}>Lädt...</p></div>;
  }

  return (
    <div className="container flex-column" style={{ maxWidth: '100%', width: '100%', position: 'relative' }}>
      
      {/* Header & Toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ margin: '0 0 0.5rem 0' }}>Berechtigungsverwaltung</h1>
          <p style={{ color: '#94a3b8', margin: 0 }}>
            Zentrale Zugriffssteuerung. Navigiere nach Projekten oder nach Mitarbeitern.
          </p>
        </div>
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem', padding: '0.25rem' }}>
          <button 
            type="button" 
            onClick={() => setViewMode('projects')}
            style={{ 
              background: viewMode === 'projects' ? '#38bdf8' : 'transparent',
              color: viewMode === 'projects' ? '#0f172a' : '#94a3b8',
              border: 'none', borderRadius: '0.375rem', padding: '0.5rem 1rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
            }}
          >
            🏗️ Nach Projekten
          </button>
          <button 
            type="button" 
            onClick={() => setViewMode('users')}
            style={{ 
              background: viewMode === 'users' ? '#38bdf8' : 'transparent',
              color: viewMode === 'users' ? '#0f172a' : '#94a3b8',
              border: 'none', borderRadius: '0.375rem', padding: '0.5rem 1rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
            }}
          >
            👤 Nach Benutzern
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="glass-panel text-center" style={{ padding: '2rem' }}><p>Noch keine Projekte angelegt.</p></div>
      ) : (
        <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start' }}>
          
          {/* =========================================================================
              LEFT PANE (MASTER)
              ========================================================================= */}
          <div style={{ width: '320px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {viewMode === 'projects' ? (
              <>
                <input 
                  type="text" 
                  placeholder="Projekte durchsuchen..." 
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  className="glass-input"
                  style={{ width: '100%', padding: '0.85rem', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem' }}
                />
                <div className="glass-panel" style={{ padding: '0.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
                  {filteredProjects.length === 0 ? (
                    <p style={{ color: '#94a3b8', padding: '1rem', textAlign: 'center', margin: 0, fontSize: '0.9rem' }}>Kein Projekt gefunden.</p>
                  ) : (
                    filteredProjects.map(p => {
                      const isActive = p.id === selectedProjectId;
                      return (
                        <div 
                          key={p.id} 
                          onClick={() => setSelectedProjectId(p.id)}
                          style={{ 
                            padding: '0.85rem 1rem', cursor: 'pointer', borderRadius: '0.375rem', marginBottom: '0.25rem',
                            background: isActive ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                            borderLeft: isActive ? '3px solid #38bdf8' : '3px solid transparent',
                            color: isActive ? '#fff' : '#cbd5e1', fontWeight: isActive ? 600 : 400
                          }}
                        >
                          {p.name}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <>
                <input 
                  type="text" 
                  placeholder="Benutzer durchsuchen..." 
                  value={userListSearch}
                  onChange={(e) => setUserListSearch(e.target.value)}
                  className="glass-input"
                  style={{ width: '100%', padding: '0.85rem', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem' }}
                />
                <div className="glass-panel" style={{ padding: '0.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
                  {filteredUsers.length === 0 ? (
                    <p style={{ color: '#94a3b8', padding: '1rem', textAlign: 'center', margin: 0, fontSize: '0.9rem' }}>Kein Benutzer gefunden.</p>
                  ) : (
                    filteredUsers.map(u => {
                      const isActive = u.id === selectedUserId;
                      return (
                        <div 
                          key={u.id} 
                          onClick={() => setSelectedUserId(u.id)}
                          style={{ 
                            padding: '0.85rem 1rem', cursor: 'pointer', borderRadius: '0.375rem', marginBottom: '0.25rem',
                            background: isActive ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                            borderLeft: isActive ? '3px solid #38bdf8' : '3px solid transparent',
                            color: isActive ? '#fff' : '#cbd5e1', fontWeight: isActive ? 600 : 400
                          }}
                        >
                          <div>{u.fullName}</div>
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.2rem' }}>@{u.userName}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          {/* =========================================================================
              RIGHT PANE (DETAIL)
              ========================================================================= */}
          <div style={{ flex: 1, minWidth: '500px' }}>
            
            {/* VIEW MODE: PROJECTS */}
            {viewMode === 'projects' && selectedProject && (
              <div className="glass-panel flex-column" style={{ padding: '2rem', gap: '2.5rem' }}>
                
                {/* Header */}
                <div style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '1.5rem' }}>
                  <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.5rem' }}>{selectedProject.name}</h2>
                  <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.9rem' }}>Zugriffsrechte für dieses Projekt</p>
                </div>

                {/* Owner Section */}
                <div>
                  <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Owner</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.02)', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                      <div>
                        <div style={{ fontSize: '0.95rem', fontWeight: 500, color: '#e2e8f0', marginBottom: '0.2rem' }}>{selectedProject.ownerName}</div>
                        <span style={{ display: 'inline-block', fontSize: '0.75rem', color: '#60a5fa', fontWeight: 600 }}>
                          Owner
                        </span>
                      </div>
                      <button 
                        type="button" 
                        onClick={() => openAddUserModal(selectedProject.id, selectedProject.name, 'Owner')}
                        style={{ background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '0.85rem', cursor: 'pointer', padding: 0, fontWeight: 500 }}
                        onMouseEnter={el => el.currentTarget.style.textDecoration = 'underline'}
                        onMouseLeave={el => el.currentTarget.style.textDecoration = 'none'}
                      >
                        Übertragen
                      </button>
                    </div>
                  </div>
                </div>

                {/* Editors Section */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Editoren</h3>
                    <button 
                      type="button" 
                      onClick={() => openAddUserModal(selectedProject.id, selectedProject.name, 'Editor')}
                      style={{ background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '0.85rem', cursor: 'pointer', padding: 0, fontWeight: 500 }}
                    >
                      + Hinzufügen
                    </button>
                  </div>
                  
                  {(() => {
                    const editors = selectedProject.members.filter(m => m.role === 'Editor');
                    if (editors.length === 0) return <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Bislang keine Editoren zugewiesen.</p>;
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                        {editors.map(e => (
                          <div key={e.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.02)', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 500, color: '#e2e8f0', marginBottom: '0.2rem' }}>{e.fullName}</div>
                              <span style={{ display: 'inline-block', fontSize: '0.75rem', color: '#34d399', fontWeight: 600 }}>
                                Editor
                              </span>
                            </div>
                            <button 
                              type="button" 
                              onClick={() => handleRevoke(selectedProject.id, e.userId)}
                              style={{ background: 'transparent', border: 'none', color: '#fca5a5', padding: 0, fontSize: '0.85rem', cursor: 'pointer', opacity: 0.8 }}
                              onMouseEnter={el => el.currentTarget.style.opacity = '1'}
                              onMouseLeave={el => el.currentTarget.style.opacity = '0.8'}
                            >
                              Entfernen
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Viewers Section */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Viewer</h3>
                    <button 
                      type="button" 
                      onClick={() => openAddUserModal(selectedProject.id, selectedProject.name, 'Viewer')}
                      style={{ background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '0.85rem', cursor: 'pointer', padding: 0, fontWeight: 500 }}
                    >
                      + Hinzufügen
                    </button>
                  </div>
                  
                  {(() => {
                    const viewers = selectedProject.members.filter(m => m.role === 'Viewer');
                    if (viewers.length === 0) return <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Bislang keine Viewer zugewiesen.</p>;
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                        {viewers.map(v => (
                          <div key={v.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.02)', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 500, color: '#e2e8f0', marginBottom: '0.2rem' }}>{v.fullName}</div>
                              <span style={{ display: 'inline-block', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>
                                Viewer
                              </span>
                            </div>
                            <button 
                              type="button" 
                              onClick={() => handleRevoke(selectedProject.id, v.userId)}
                              style={{ background: 'transparent', border: 'none', color: '#fca5a5', padding: 0, fontSize: '0.85rem', cursor: 'pointer', opacity: 0.8 }}
                              onMouseEnter={el => el.currentTarget.style.opacity = '1'}
                              onMouseLeave={el => el.currentTarget.style.opacity = '0.8'}
                            >
                              Entfernen
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* VIEW MODE: USERS */}
            {viewMode === 'users' && selectedUser && (
              <div className="glass-panel flex-column" style={{ padding: '2rem', gap: '2.5rem' }}>
                
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '1.5rem' }}>
                  <div>
                    <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.5rem' }}>{selectedUser.fullName}</h2>
                    <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.9rem' }}>@{selectedUser.userName}</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {/* SEARCH FIELD */}
                    <input 
                      type="text" 
                      placeholder="Projekt suchen..." 
                      value={availableProjectSearch}
                      onChange={(e) => setAvailableProjectSearch(e.target.value)}
                      className="glass-input"
                      style={{ padding: '0.5rem 0.75rem', width: '250px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.375rem', fontSize: '0.85rem' }}
                    />
                    
                    {/* DRAGGABLE ROLE BUTTONS */}
                    <button 
                      type="button" 
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', 'Editor');
                        setDraggedRole('Editor');
                      }}
                      onDragEnd={() => setDraggedRole(null)}
                      onClick={() => openAddProjectModal(selectedUser.id, selectedUser.fullName, 'Editor')}
                      style={{ 
                        display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: '#34d399', 
                        background: 'transparent', border: '1px solid rgba(52, 211, 153, 0.3)', borderRadius: '0.375rem', padding: '0.4rem 0.8rem', 
                        cursor: 'grab', fontWeight: 500, boxShadow: draggedRole === 'Editor' ? '0 0 10px rgba(52,211,153,0.5)' : 'none' 
                      }}
                      title="Klicken zum Hinzufügen ODER auf ein Projekt ziehen"
                    >
                      <span style={{ cursor: 'grab' }}>🤚</span> Editor
                    </button>
                    
                    <button 
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', 'Viewer');
                        setDraggedRole('Viewer');
                      }}
                      onDragEnd={() => setDraggedRole(null)}
                      onClick={() => openAddProjectModal(selectedUser.id, selectedUser.fullName, 'Viewer')}
                      style={{ 
                        display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: '#94a3b8', 
                        background: 'transparent', border: '1px solid rgba(148, 163, 184, 0.3)', borderRadius: '0.375rem', padding: '0.4rem 0.8rem', 
                        cursor: 'grab', fontWeight: 500, boxShadow: draggedRole === 'Viewer' ? '0 0 10px rgba(148,163,184,0.5)' : 'none' 
                      }}
                      title="Klicken zum Hinzufügen ODER auf ein Projekt ziehen"
                    >
                      <span style={{ cursor: 'grab' }}>🤚</span> Viewer
                    </button>
                  </div>
                </div>

                {/* Section A: Assigned Projects */}
                <div>
                  <h3 style={{ margin: '0 0 1rem 0', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Zugewiesene Projekte</h3>
                  
                  {userProjects.length === 0 ? (
                    <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Dieser Benutzer hat noch Zugriff auf kein Projekt.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                      {userProjects.map(({ project, role }) => {
                        const isOwner = role === 'Owner';
                        const roleColor = isOwner ? '#60a5fa' : role === 'Editor' ? '#34d399' : '#94a3b8';
                        
                        const canDrop = !isOwner && draggedRole && draggedRole !== role;
                        const isDragOver = dragOverProjectId === project.id && canDrop;

                        return (
                          <div 
                            key={project.id} 
                            onDragOver={(e) => {
                              if (canDrop) {
                                e.preventDefault();
                                if (dragOverProjectId !== project.id) setDragOverProjectId(project.id);
                              }
                            }}
                            onDragLeave={() => {
                              if (dragOverProjectId === project.id) setDragOverProjectId(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (canDrop && selectedUser) {
                                handleRoleChange(project.id, selectedUser.id, draggedRole);
                              }
                              setDragOverProjectId(null);
                              setDraggedRole(null);
                            }}
                            style={{ 
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between', 
                              background: isDragOver ? (draggedRole === 'Editor' ? 'rgba(52, 211, 153, 0.15)' : 'rgba(148, 163, 184, 0.2)') : 'rgba(255,255,255,0.02)', 
                              padding: '0.75rem 1rem', 
                              borderRadius: '0.5rem', 
                              border: isDragOver ? (draggedRole === 'Editor' ? '1px dashed #34d399' : '1px dashed #94a3b8') : '1px solid rgba(255,255,255,0.05)',
                              transition: 'all 0.1s',
                              transform: isDragOver ? 'scale(1.02)' : 'scale(1)'
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 500, color: '#e2e8f0', marginBottom: '0.2rem' }}>{project.name}</div>
                              <span style={{ display: 'inline-block', fontSize: '0.75rem', color: roleColor, fontWeight: 600 }}>
                                {role} {isDragOver && <span style={{ color: draggedRole === 'Editor' ? '#34d399' : '#94a3b8' }}>➔ {draggedRole}</span>}
                              </span>
                            </div>
                            {!isOwner ? (
                              <button 
                                type="button" 
                                onClick={() => handleRevoke(project.id, selectedUser.id)}
                                style={{ background: 'transparent', border: 'none', color: '#fca5a5', padding: 0, fontSize: '0.85rem', cursor: 'pointer', opacity: 0.8 }}
                                onMouseEnter={el => el.currentTarget.style.opacity = '1'}
                                onMouseLeave={el => el.currentTarget.style.opacity = '0.8'}
                              >
                                Entziehen
                              </button>
                            ) : (
                              <span style={{ color: '#64748b', fontSize: '0.8rem', fontStyle: 'italic' }}>Owner</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section B: Available Projects (Drop Zones) */}
                <div style={{ marginTop: '1rem' }}>
                  <h3 style={{ margin: '0 0 1rem 0', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: draggedRole ? '#38bdf8' : '#64748b' }}>
                    Verfügbare Projekte {draggedRole && ' (Ziehe die Rolle hierher)'}
                  </h3>

                  {filteredAvailableProjects.length === 0 ? (
                    <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Keine weiteren Projekte verfügbar.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem', maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                      {filteredAvailableProjects.map(p => {
                        const isDragOver = dragOverProjectId === p.id;
                        
                        return (
                          <div 
                            key={p.id} 
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (draggedRole && dragOverProjectId !== p.id) {
                                setDragOverProjectId(p.id);
                              }
                            }}
                            onDragLeave={() => {
                              if (dragOverProjectId === p.id) setDragOverProjectId(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedRole && selectedUser) {
                                handleRoleChange(p.id, selectedUser.id, draggedRole);
                              }
                              setDragOverProjectId(null);
                              setDraggedRole(null);
                            }}
                            style={{ 
                              background: isDragOver ? (draggedRole === 'Editor' ? 'rgba(52, 211, 153, 0.15)' : 'rgba(148, 163, 184, 0.2)') : 'transparent', 
                              border: isDragOver ? (draggedRole === 'Editor' ? '1px dashed #34d399' : '1px dashed #94a3b8') : '1px solid rgba(255,255,255,0.1)', 
                              padding: '0.75rem 1rem', 
                              borderRadius: '0.5rem',
                              transition: 'all 0.1s',
                              transform: isDragOver ? 'scale(1.02)' : 'scale(1)',
                              cursor: draggedRole ? 'copy' : 'default'
                            }}
                          >
                            <span style={{ fontSize: '0.95rem', color: '#e2e8f0', fontWeight: isDragOver ? 600 : 400 }}>{p.name}</span>
                            {isDragOver && <div style={{ fontSize: '0.75rem', color: draggedRole === 'Editor' ? '#34d399' : '#cbd5e1', marginTop: '0.4rem' }}>{draggedRole} zuweisen...</div>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Empty state handling */}
            {viewMode === 'projects' && !selectedProject && (
              <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}><p style={{ color: '#94a3b8' }}>Bitte wähle links ein Projekt aus.</p></div>
            )}
            {viewMode === 'users' && !selectedUser && (
              <div className="glass-panel text-center" style={{ padding: '4rem 2rem' }}><p style={{ color: '#94a3b8' }}>Bitte wähle links einen Benutzer aus.</p></div>
            )}
          </div>

        </div>
      )}

      {/* Unified Add Modal (Smart Modal) */}
      {modalState.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div className="glass-panel flex-column" style={{ width: '100%', maxWidth: '400px', overflow: 'visible' }}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
                {modalState.role === 'Owner' ? 'Owner übertragen' : `${modalState.role} zuweisen`}
              </h2>
              <button type="button" style={{ background: 'transparent', color: '#94a3b8', fontSize: '1.5rem', padding: 0 }} onClick={closeModal}>✕</button>
            </div>
            
            <p style={{ color: '#cbd5e1', fontSize: '0.9rem', marginTop: '-0.5rem', marginBottom: '1.5rem' }}>
              {modalState.type === 'addUser' ? 'Projekt: ' : 'Benutzer: '}
              <strong>{modalState.targetName}</strong>
            </p>

            <form onSubmit={handleModalSubmit} className="flex-column" style={{ gap: '1.5rem' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
                  {modalState.type === 'addUser' ? 'Benutzer suchen' : 'Projekt suchen'} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input 
                  type="text" 
                  placeholder={modalState.type === 'addUser' ? 'Name oder Username...' : 'Projektname...'}
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    setSelectedItemId('');
                    setShowDropdown(true);
                  }}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                  style={{ width: '100%' }}
                  required={!selectedItemId}
                />
                
                {/* Search Dropdown */}
                {showDropdown && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem', maxHeight: '180px', overflowY: 'auto', zIndex: 110, marginTop: '4px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
                    {modalState.type === 'addUser' && filteredModalUsers.length > 0 && filteredModalUsers.map(u => (
                      <div 
                        key={u.id}
                        style={{ padding: '0.6rem 0.8rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.9rem' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        onClick={() => {
                          setSelectedItemId(u.id);
                          setSearchQuery(`${u.fullName} (${u.userName})`);
                          setShowDropdown(false);
                        }}
                      >
                        {u.fullName} <span style={{ color: '#94a3b8', fontSize: '0.9em' }}>({u.userName})</span>
                      </div>
                    ))}
                    {modalState.type === 'addProject' && filteredModalProjects.length > 0 && filteredModalProjects.map(p => (
                      <div 
                        key={p.id}
                        style={{ padding: '0.6rem 0.8rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.9rem' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        onClick={() => {
                          setSelectedItemId(p.id);
                          setSearchQuery(p.name);
                          setShowDropdown(false);
                        }}
                      >
                        {p.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="secondary" onClick={closeModal}>Abbrechen</button>
                <button type="submit" className={modalState.role === 'Owner' ? 'danger' : ''}>
                  {modalState.role === 'Owner' ? 'Übertragen' : 'Zuweisen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
