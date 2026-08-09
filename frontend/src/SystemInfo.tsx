import { useState, useEffect, useContext } from 'react';
import { AuthContext } from './App';

declare const __COMMIT_COUNT__: string;

interface SystemMetrics {
  os: string;
  architecture: string;
  cpuModel: string;
  cpuUsage: number;
  totalRam: string;
  usedRam: string;
  ramUsagePercent: number;
  dbType: string;
  dbStatus: string;
  dbSize: string;
}

export default function SystemInfo() {
  const { user } = useContext(AuthContext);
  const isAdmin = user?.roles?.includes('Admin');

  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  // In the future this will fetch from the real backend endpoint.
  // For now, we mock it after a short delay to demonstrate the UI.
  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      setMetrics({
        os: 'Windows Server 2022',
        architecture: 'x64',
        cpuModel: 'Intel Xeon Gold 6230',
        cpuUsage: 12.4,
        totalRam: '32 GB',
        usedRam: '14.2 GB',
        ramUsagePercent: 44,
        dbType: 'PostgreSQL 15',
        dbStatus: 'Online',
        dbSize: '2.4 GB'
      });
      setLoading(false);
    }, 800);
    return () => clearTimeout(timer);
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="container" style={{ margin: '0 auto', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
          <div>
            <img src="/images/only_logo_white.png" alt="Solidtrace Logo" height={64} style={{ opacity: 0.9 }} />
          </div>
          
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', color: '#f8fafc' }}>Solidtrace</h1>
            <div style={{ color: '#94a3b8', fontSize: '1rem', marginTop: '0.25rem' }}>
              v{new Date().getFullYear()}.0.{typeof __COMMIT_COUNT__ !== 'undefined' ? __COMMIT_COUNT__ : 'local'}
            </div>
          </div>

          <div style={{ width: '40px', height: '2px', background: 'rgba(255,255,255,0.1)', margin: '1.5rem 0 1rem 0' }}></div>

          <div style={{ color: '#64748b', fontSize: '0.95rem', lineHeight: 1.8 }}>
            <div>Made with <span className="animated-heart" style={{ display: 'inline-block' }}>❤️</span> in Berlin</div>
            <div>&copy; {new Date().getFullYear()} SynShift Labs</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ margin: '0 auto', paddingTop: '2rem', paddingBottom: '4rem', display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 600, color: '#f8fafc' }}>System-Informationen</h1>
          <p style={{ color: '#94a3b8', marginTop: '0.5rem', fontSize: '0.95rem' }}>Echtzeit-Metriken und Status der Infrastruktur</p>
        </div>
      </div>

      {loading ? (
        <div style={{ color: '#64748b' }}>Lade System-Metriken...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Section: Application Server */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ padding: '0.4rem', background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', borderRadius: '0.5rem' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>
              </div>
              <h2 style={{ fontSize: '1.25rem', color: '#f8fafc', margin: 0 }}>Application Server (Host)</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
              
              {/* OS Card */}
              <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.2rem' }}>Betriebssystem</div>
                  <div style={{ fontSize: '1rem', fontWeight: 500, color: '#f8fafc' }}>{metrics?.os} ({metrics?.architecture})</div>
                </div>
              </div>

              {/* CPU Card */}
              <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1rem', color: '#f8fafc' }}>Prozessor</h3>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{metrics?.cpuModel}</div>
                  </div>
                </div>
                
                <div style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: '#cbd5e1' }}>Auslastung</span>
                  <span style={{ fontWeight: 600, color: '#fff' }}>{metrics?.cpuUsage}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${metrics?.cpuUsage}%`, height: '100%', background: '#34d399', borderRadius: '3px' }}></div>
                </div>
              </div>

              {/* RAM Card */}
              <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(168, 85, 247, 0.1)', color: '#c084fc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="18" rx="2" ry="2"></rect><line x1="6" y1="7" x2="6" y2="17"></line><line x1="10" y1="7" x2="10" y2="17"></line><line x1="14" y1="7" x2="14" y2="17"></line><line x1="18" y1="7" x2="18" y2="17"></line></svg>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1rem', color: '#f8fafc' }}>Arbeitsspeicher</h3>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{metrics?.totalRam} Gesamt</div>
                  </div>
                </div>
                
                <div style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: '#cbd5e1' }}>Belegt ({metrics?.usedRam})</span>
                  <span style={{ fontWeight: 600, color: '#fff' }}>{metrics?.ramUsagePercent}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${metrics?.ramUsagePercent}%`, height: '100%', background: '#c084fc', borderRadius: '3px' }}></div>
                </div>
              </div>

            </div>
          </div>

          {/* Section: Database Server */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ padding: '0.4rem', background: 'rgba(56, 189, 248, 0.1)', color: '#38bdf8', borderRadius: '0.5rem' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>
              </div>
              <h2 style={{ fontSize: '1.25rem', color: '#f8fafc', margin: 0 }}>Database Server</h2>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
              
              {/* Database Engine Card */}
              <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(236, 72, 153, 0.1)', color: '#ec4899', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.2rem', display: 'flex', justifyContent: 'space-between' }}>
                    Engine
                    <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#34d399' }}></div>
                      {metrics?.dbStatus}
                    </span>
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 500, color: '#f8fafc' }}>
                    {metrics?.dbType}
                  </div>
                </div>
              </div>

              {/* Database Storage Card */}
              <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.1)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.2rem', display: 'flex', justifyContent: 'space-between' }}>
                    Aktuelle Größe
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 500, color: '#f8fafc', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{metrics?.dbSize}</span>
                    <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 400 }}>ausreichend</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

        </div>
      )}

      {/* Footer Text at the very bottom */}
      {!loading && (
        <div style={{ 
          textAlign: 'center', 
          marginTop: '6rem', 
          color: '#64748b', 
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap'
        }}>
          <span>Solidtrace v{new Date().getFullYear()}.0.{typeof __COMMIT_COUNT__ !== 'undefined' ? __COMMIT_COUNT__ : 'local'}</span>
          <span style={{ color: 'rgba(255,255,255,0.1)' }}>|</span>
          <span>Made with <span className="animated-heart" style={{ display: 'inline-block' }}>❤️</span> in Berlin</span>
          <span style={{ color: 'rgba(255,255,255,0.1)' }}>|</span>
          <span>&copy; {new Date().getFullYear()} SynShift Labs</span>
        </div>
      )}

    </div>
  );
}
