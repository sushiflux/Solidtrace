import { Link, useLocation } from 'react-router-dom';
import AccessRequestsBell from './AccessRequestsBell';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const icons = {
  dashboard: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  ),
  users: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  access: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  ),
  settings: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  security: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z" />
    </svg>
  ),
  auditLog: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" />
    </svg>
  )
};

declare const __COMMIT_COUNT__: string;

export default function Sidebar({ isAdmin, user }: { isAdmin: boolean, user: any }) {
  const location = useLocation();

  const mainItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: icons.dashboard }
  ];

  const adminItems: NavItem[] = [
    { to: '/admin/users', label: 'Benutzer & Rollen', icon: icons.users },
    { to: '/admin/project-access', label: 'Projekt-Zugriffsrechte', icon: icons.access },
    { to: '/admin/audit-log', label: 'Audit-Log', icon: icons.auditLog },
    { to: '/admin/settings', label: 'Systemeinstellungen', icon: icons.settings }
  ];

  const renderLink = (item: NavItem) => {
    const isActive = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
    return (
      <Link key={item.to} to={item.to} className={`sidebar-link${isActive ? ' active' : ''}`}>
        {item.icon}
        {item.label}
      </Link>
    );
  };

  const handleLogout = () => {
    fetch('/api/auth/logout', { method: 'POST' }).then(() => window.location.reload());
  };

  return (
    <aside className="sidebar">
      <Link to="/" className="sidebar-brand">
        <img src="/images/only_logo_white.png" alt="" height={28} style={{ opacity: 0.9 }} />
        Solidtrace
      </Link>

      <nav className="sidebar-nav">
        {mainItems.map(renderLink)}

        {isAdmin && (
          <>
            <div className="sidebar-section-label">Administration</div>
            {adminItems.map(renderLink)}
          </>
        )}
      </nav>

      {/* Spacer to push everything else to the bottom */}
      <div style={{ marginTop: 'auto' }}></div>

      {/* User Profile Card */}
      {user && (
        <div style={{ 
          background: 'rgba(255,255,255,0.03)', 
          border: '1px solid rgba(255,255,255,0.08)', 
          borderRadius: '0.75rem', 
          padding: '0.75rem',
          display: 'flex', 
          alignItems: 'center', 
          gap: '0.75rem',
          marginBottom: '1rem'
        }}>
          <div style={{ 
            width: '32px', height: '32px', 
            borderRadius: '50%', 
            background: 'var(--primary)', 
            color: '#fff', 
            display: 'flex', alignItems: 'center', justifyContent: 'center', 
            fontWeight: 600, fontSize: '0.9rem',
            flexShrink: 0
          }}>
            {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
          </div>
          
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 500, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.fullName}
            </span>
            <span style={{ fontSize: '0.7rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.roles && user.roles.length > 0 ? user.roles[0] : 'Benutzer'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <AccessRequestsBell />
            <Link to="/account/security" title="Konto-Sicherheit" style={{ color: '#94a3b8', padding: '0.25rem', borderRadius: '0.25rem' }} onMouseEnter={e => e.currentTarget.style.color = '#fff'} onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z" /></svg>
            </Link>
            <button onClick={handleLogout} title="Abmelden" style={{ background: 'transparent', border: 'none', padding: '0.25rem', color: '#94a3b8', cursor: 'pointer', borderRadius: '0.25rem' }} onMouseEnter={e => e.currentTarget.style.color = '#ef4444'} onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
            </button>
          </div>
        </div>
      )}

      <>
        <hr style={{ border: 'none', borderTop: '1px solid rgba(255,255,255,0.08)', margin: '0 0.5rem 1rem 0.5rem' }} />
        
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.5rem' }}>
          <Link to="/system/info" title="System-Informationen" style={{ 
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: '36px', height: '36px', borderRadius: '50%',
            background: location.pathname.startsWith('/system/info') ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
            color: location.pathname.startsWith('/system/info') ? '#60a5fa' : '#64748b',
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => {
            if (!location.pathname.startsWith('/system/info')) {
              e.currentTarget.style.color = '#94a3b8';
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
            }
          }}
          onMouseLeave={e => {
            if (!location.pathname.startsWith('/system/info')) {
              e.currentTarget.style.color = '#64748b';
              e.currentTarget.style.background = 'transparent';
            }
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
          </Link>
        </div>
      </>

    </aside>
  );
}
