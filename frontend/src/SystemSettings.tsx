import { useState, useEffect } from 'react';

interface LdapSettings {
  enabled: boolean;
  host: string;
  port: number;
  useSsl: boolean;
  useStartTls: boolean;
  bindDn: string;
  isPasswordSet: boolean;
  baseDn: string;
}

interface LdapTestEntry {
  dn: string;
  displayName: string;
}

interface LdapTestResponse {
  success: boolean;
  message: string;
  entries: LdapTestEntry[];
}

// Eigene, in sich geschlossene Sektion fuer die LDAP-Anbindung: Verbindungsdaten, TLS-Modus,
// Bind-Account und ein Test-Button, der (ohne vorher zu speichern) direkt gegen den Server
// verbindet und die ersten Eintraege unter der Base DN als Beweis anzeigt.
function LdapPanel() {
  const [settings, setSettings] = useState<LdapSettings | null>(null);
  const [form, setForm] = useState({
    enabled: false,
    host: '',
    port: 389,
    tlsMode: 'none' as 'none' | 'starttls' | 'ldaps',
    bindDn: '',
    bindPassword: '',
    baseDn: ''
  });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [testResult, setTestResult] = useState<LdapTestResponse | null>(null);

  const loadSettings = () => {
    fetch('/api/settings/ldap')
      .then(res => res.json())
      .then((data: LdapSettings) => {
        setSettings(data);
        setForm({
          enabled: data.enabled,
          host: data.host,
          port: data.port,
          tlsMode: data.useSsl ? 'ldaps' : data.useStartTls ? 'starttls' : 'none',
          bindDn: data.bindDn,
          bindPassword: '',
          baseDn: data.baseDn
        });
      });
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const buildConnectionParams = () => ({
    host: form.host,
    port: form.port,
    useSsl: form.tlsMode === 'ldaps',
    useStartTls: form.tlsMode === 'starttls',
    bindDn: form.bindDn,
    bindPassword: form.bindPassword || undefined,
    baseDn: form.baseDn
  });

  const handleSave = async () => {
    setSaving(true);
    setSavedMessage('');
    const res = await fetch('/api/settings/ldap', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: form.enabled,
        host: form.host,
        port: form.port,
        useSsl: form.tlsMode === 'ldaps',
        useStartTls: form.tlsMode === 'starttls',
        bindDn: form.bindDn,
        bindPassword: form.bindPassword || null,
        baseDn: form.baseDn
      })
    });
    if (res.ok) {
      setSavedMessage('Gespeichert.');
      setTimeout(() => setSavedMessage(''), 3000);
      loadSettings();
    } else {
      alert(await res.text() || 'Speichern fehlgeschlagen.');
    }
    setSaving(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/settings/ldap/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildConnectionParams())
      });
      const data: LdapTestResponse = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({ success: false, message: 'Anfrage an den Server fehlgeschlagen.', entries: [] });
    } finally {
      setTesting(false);
    }
  };

  if (!settings) {
    return <div style={{ color: '#64748b', fontSize: '0.9rem' }}>Lade Konfiguration...</div>;
  }

  return (
    <div className="flex-column" style={{ gap: '1.5rem' }}>
      <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '1rem', padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 600 }}>LDAP-/Active-Directory-Anbindung</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>Verbindungsdaten für den Verzeichnisdienst.</p>
          </div>
          <label className="toggle-switch" style={{ transform: 'scale(0.85)' }}>
            <input type="checkbox" checked={form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} />
            <span className="toggle-slider"></span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Host</label>
            <input type="text" placeholder="dc01.firma.local" value={form.host} onChange={e => setForm({ ...form, host: e.target.value })} style={{ width: '100%', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Port</label>
            <input type="number" value={form.port} onChange={e => setForm({ ...form, port: parseInt(e.target.value, 10) || 0 })} style={{ width: '100%', boxSizing: 'border-box' }} />
          </div>
        </div>

        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Verschlüsselung</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {([
              { value: 'none', label: 'Keine' },
              { value: 'starttls', label: 'StartTLS' },
              { value: 'ldaps', label: 'LDAPS' }
            ] as const).map(opt => (
              <button
                key={opt.value}
                type="button"
                className="secondary"
                onClick={() => setForm({ ...form, tlsMode: opt.value })}
                style={{
                  padding: '0.4rem 0.9rem', fontSize: '0.85rem',
                  background: form.tlsMode === opt.value ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                  color: form.tlsMode === opt.value ? '#60a5fa' : '#94a3b8',
                  borderColor: form.tlsMode === opt.value ? 'rgba(59, 130, 246, 0.4)' : undefined
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Bind-DN (Benutzername)</label>
            <input type="text" placeholder="CN=svc-solidtrace,OU=ServiceAccounts,DC=firma,DC=local" value={form.bindDn} onChange={e => setForm({ ...form, bindDn: e.target.value })} style={{ width: '100%', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Bind-Passwort</label>
            <input
              type="password"
              placeholder={settings.isPasswordSet ? '•••••••• (unverändert lassen)' : 'Passwort eingeben'}
              value={form.bindPassword}
              onChange={e => setForm({ ...form, bindPassword: e.target.value })}
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.3rem' }}>Base DN</label>
          <input type="text" placeholder="OU=Mitarbeiter,DC=firma,DC=local" value={form.baseDn} onChange={e => setForm({ ...form, baseDn: e.target.value })} style={{ width: '100%', boxSizing: 'border-box' }} />
        </div>

        <div className="flex-row" style={{ gap: '0.75rem', alignItems: 'center' }}>
          <button type="button" className="secondary" disabled={testing || !form.host} onClick={handleTest}>
            {testing ? 'Verbindung wird getestet...' : 'Verbindung testen'}
          </button>
          <button type="button" disabled={saving} onClick={handleSave}>
            {saving ? 'Speichert...' : 'Speichern'}
          </button>
          {savedMessage && <span style={{ color: '#4ade80', fontSize: '0.85rem' }}>{savedMessage}</span>}
        </div>
      </div>

      {testResult && (
        <div style={{
          background: testResult.success ? 'rgba(16, 185, 129, 0.06)' : 'rgba(239, 68, 68, 0.06)',
          border: `1px solid ${testResult.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          borderRadius: '1rem', padding: '1.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: testResult.entries.length > 0 ? '1rem' : 0 }}>
            {testResult.success ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
            )}
            <strong style={{ color: testResult.success ? '#4ade80' : '#f87171', fontSize: '0.9rem' }}>{testResult.message}</strong>
          </div>

          {testResult.entries.length > 0 && (
            <div className="flex-column" style={{ gap: '0.4rem', maxHeight: '240px', overflowY: 'auto' }}>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Gefunden unter der Base DN:</span>
              {testResult.entries.map((e, i) => (
                <div key={i} style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem' }}>
                  <div style={{ fontSize: '0.85rem', color: '#f8fafc' }}>{e.displayName}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontFamily: 'monospace' }}>{e.dn}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface Settings {
  passwordMinLength: number;
  passwordRequireDigit: boolean;
  passwordRequireUppercase: boolean;
  passwordRequireLowercase: boolean;
  passwordRequireSpecialChar: boolean;
  enableTotp: boolean;
  enableFido2: boolean;
}

type BoolField = Exclude<keyof Settings, 'passwordMinLength'>;

export default function SystemSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [minLengthInput, setMinLengthInput] = useState('1');
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('security');

  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        setSettings(data);
        setMinLengthInput(String(data.passwordMinLength));
      });
  }, []);

  const save = async (updated: Settings) => {
    setSaving(true);
    setSavedMessage('');
    setError('');
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data);
      setMinLengthInput(String(data.passwordMinLength));
      setSavedMessage('Gespeichert.');
      setTimeout(() => setSavedMessage(''), 3000);
    } else {
      const data = await res.json().catch(() => null);
      setError(data?.message || 'Speichern fehlgeschlagen.');
    }
    setSaving(false);
  };

  const handleToggle = (field: BoolField, checked: boolean) => {
    if (!settings) return;
    save({ ...settings, [field]: checked });
  };

  const commitMinLength = () => {
    if (!settings) return;
    const parsed = Math.max(1, Math.min(128, parseInt(minLengthInput, 10) || 1));
    setMinLengthInput(String(parsed));
    if (parsed !== settings.passwordMinLength) {
      save({ ...settings, passwordMinLength: parsed });
    }
  };

  const ToggleRow = ({ field, title, description, borderBottom, compact }: { field: BoolField; title: string, description: string, borderBottom?: boolean, compact?: boolean }) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: compact ? '0.75rem 1rem' : '1.25rem 0', borderBottom: borderBottom ? '1px solid rgba(255,255,255,0.08)' : 'none', background: compact ? 'rgba(255,255,255,0.02)' : 'transparent', borderRadius: compact ? '0.5rem' : '0' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', paddingRight: '1rem' }}>
        <label htmlFor={field} style={{ cursor: 'pointer', margin: 0, fontWeight: 500, color: '#f8fafc', fontSize: compact ? '0.9rem' : '0.95rem' }}>{title}</label>
        <span style={{ fontSize: '0.75rem', color: '#94a3b8', lineHeight: 1.3 }}>{description}</span>
      </div>
      <label className="toggle-switch" style={{ transform: compact ? 'scale(0.8)' : 'scale(0.85)' }}>
        <input
          type="checkbox"
          id={field}
          checked={settings ? settings[field] : false}
          disabled={saving}
          onChange={e => handleToggle(field, e.target.checked)}
        />
        <span className="toggle-slider"></span>
      </label>
    </div>
  );

  const tabs = [
    { id: 'security', label: 'Sicherheit & Login', icon: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/> },
    { id: 'ldap', label: 'Active Directory', icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></> },
    { id: 'smtp', label: 'E-Mail & SMTP', icon: <><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></> },
    { id: 'audit', label: 'Audit', icon: <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></> },
    { id: 'design', label: 'Design', icon: <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/> }
  ];

  return (
    <div className="container">
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 600, color: '#f8fafc' }}>Systemeinstellungen</h1>
          <p style={{ color: '#94a3b8', marginTop: '0.5rem', fontSize: '0.95rem' }}>Verwalten Sie die globale Konfiguration der Plattform.</p>
        </div>
        
        {savedMessage && (
          <div style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#4ade80', padding: '0.5rem 1rem', borderRadius: '2rem', border: '1px solid rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', animation: 'fadeIn 0.3s ease' }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            {savedMessage}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '2.5rem', width: '100%' }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1,
              justifyContent: 'center',
              display: 'flex', alignItems: 'center', gap: '0.5rem', 
              padding: '1rem 0.5rem',
              background: 'transparent',
              color: activeTab === tab.id ? '#3b82f6' : '#94a3b8',
              border: 'none', 
              borderBottom: activeTab === tab.id ? '2px solid #3b82f6' : '2px solid transparent',
              cursor: 'pointer', 
              fontWeight: activeTab === tab.id ? 500 : 400,
              transition: 'all 0.2s',
              marginBottom: '-1px',
              whiteSpace: 'nowrap'
            }}
            onMouseEnter={(e) => { if (activeTab !== tab.id) { e.currentTarget.style.color = '#cbd5e1'; } }}
            onMouseLeave={(e) => { if (activeTab !== tab.id) { e.currentTarget.style.color = '#94a3b8'; } }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{tab.icon}</svg>
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ paddingBottom: '4rem' }}>
        {activeTab === 'security' && (
          <div>
            {!settings ? (
              <div style={{ color: '#64748b', fontSize: '0.9rem' }}>Lade Konfiguration...</div>
            ) : (
              <div className="flex-column" style={{ gap: '1.5rem' }}>
                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '1rem', padding: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 600 }}>Passwort-Anforderungen</h3>
                  <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.85rem', color: '#94a3b8' }}>
                    Bestimmt, welche Passwörter für neue und geänderte Konten akzeptiert werden.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '0.5rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <label htmlFor="passwordMinLength" style={{ cursor: 'pointer', margin: 0, fontWeight: 500, color: '#f8fafc', fontSize: '0.9rem' }}>Mindestlänge</label>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Anzahl der Zeichen</span>
                      </div>
                      <input
                        id="passwordMinLength"
                        type="number"
                        min={1}
                        max={128}
                        className="glass-input"
                        style={{ width: '70px', padding: '0.4rem', textAlign: 'center', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem' }}
                        value={minLengthInput}
                        disabled={saving}
                        onChange={e => setMinLengthInput(e.target.value)}
                        onBlur={commitMinLength}
                      />
                    </div>

                    <ToggleRow field="passwordRequireDigit" title="Ziffer erforderlich" description="Mindestens eine Zahl (0-9)." compact />
                    <ToggleRow field="passwordRequireUppercase" title="Großbuchstabe" description="Mindestens ein Großbuchstabe (A-Z)." compact />
                    <ToggleRow field="passwordRequireLowercase" title="Kleinbuchstabe" description="Mindestens ein Kleinbuchstabe (a-z)." compact />
                    <ToggleRow field="passwordRequireSpecialChar" title="Sonderzeichen" description="Mindestens ein Zeichen wie !, ? oder %." compact />
                  </div>

                  {error && <div style={{ color: '#f87171', fontSize: '0.85rem', marginTop: '1rem' }}>{error}</div>}
                </div>

                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '1rem', padding: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 600 }}>Multi-Faktor-Authentifizierung (MFA)</h3>
                  <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                    TOTP und FIDO2 kann jeder Nutzer jederzeit freiwillig für sich selbst einrichten. Diese Schalter machen die jeweilige Methode zusätzlich für ALLE Nutzer verpflichtend (Nutzer ohne eingerichteten zweiten Faktor werden beim nächsten Login zur Einrichtung gezwungen).
                  </p>
                  <ToggleRow
                    field="enableTotp"
                    title="Authenticator-App (TOTP) verpflichtend"
                    description="Jeder Nutzer muss eine Authenticator-App (z.B. Google Authenticator) oder einen Sicherheitsschlüssel einrichten."
                    borderBottom
                  />
                  <ToggleRow
                    field="enableFido2"
                    title="Sicherheitsschlüssel (FIDO2) verpflichtend"
                    description="Jeder Nutzer muss einen Sicherheitsschlüssel (YubiKey, Passkey) oder eine Authenticator-App einrichten."
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'ldap' && <LdapPanel />}

        {activeTab === 'smtp' && (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '1rem' }}>
            <svg style={{ color: '#64748b', marginBottom: '1.5rem' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            <h3 style={{ color: '#cbd5e1', marginBottom: '0.5rem', fontSize: '1.25rem' }}>SMTP-Konfiguration folgt in Kürze</h3>
            <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '400px', margin: '0 auto' }}>Bald verfügbar. Konfigurieren Sie Server, Port, SSL/TLS und Zugangsdaten für den Mailversand.</p>
          </div>
        )}

        {activeTab === 'audit' && (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '1rem' }}>
            <svg style={{ color: '#64748b', marginBottom: '1.5rem' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <h3 style={{ color: '#cbd5e1', marginBottom: '0.5rem', fontSize: '1.25rem' }}>Audit-Einstellungen folgen in Kürze</h3>
            <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '400px', margin: '0 auto' }}>Stellen Sie ein, wie viele Tage Logins und Änderungen archiviert werden sollen (z.B. 90, 180, 365 Tage).</p>
          </div>
        )}

        {activeTab === 'design' && (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '1rem' }}>
            <svg style={{ color: '#64748b', marginBottom: '1.5rem' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            <h3 style={{ color: '#cbd5e1', marginBottom: '0.5rem', fontSize: '1.25rem' }}>Branding-Optionen folgen in Kürze</h3>
            <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '400px', margin: '0 auto' }}>Hier wird in Zukunft der Upload für Ihr Firmenlogo und die Anpassung der Primärfarbe möglich sein.</p>
          </div>
        )}
      </div>
      <style>{`@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
    </div>
  );
}
