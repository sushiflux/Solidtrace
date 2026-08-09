import { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { isWebAuthnSupported, registerFido2Credential } from './webauthn';

interface Fido2Credential {
  id: number;
  nickname: string;
  createdAt: string;
}

export default function AccountSecurity() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  const [setupSecret, setSetupSecret] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  // EnableTotp/EnableFido2 sind keine Freischalt-Schalter mehr, sondern legen fest, ob
  // mindestens ein zweiter Faktor fuer ALLE User Pflicht ist - TOTP/FIDO2 selbst kann jeder
  // jederzeit freiwillig einrichten, unabhaengig von diesen Flags (siehe AuthController).
  const [mfaMandatory, setMfaMandatory] = useState(false);
  const [fido2Credentials, setFido2Credentials] = useState<Fido2Credential[]>([]);
  const [fido2Error, setFido2Error] = useState('');
  const [fido2Busy, setFido2Busy] = useState(false);
  const [newNickname, setNewNickname] = useState('');

  const mfaSatisfied = enabled || fido2Credentials.length > 0;

  const fetchStatus = async () => {
    const [statusRes, methodsRes, fido2Res] = await Promise.all([
      fetch('/api/auth/2fa/status'),
      fetch('/api/settings/auth-methods'),
      fetch('/api/auth/fido2/credentials')
    ]);
    if (statusRes.ok) {
      const data = await statusRes.json();
      setEnabled(data.enabled);
    }
    if (methodsRes.ok) {
      const data = await methodsRes.json();
      setMfaMandatory(data.enableTotp || data.enableFido2);
    }
    if (fido2Res.ok) {
      setFido2Credentials(await fido2Res.json());
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const addFido2Credential = async (e: React.FormEvent) => {
    e.preventDefault();
    setFido2Error('');
    setFido2Busy(true);
    try {
      await registerFido2Credential(newNickname.trim() || 'Sicherheitsschlüssel');
      setNewNickname('');
      await fetchStatus();
    } catch (err: any) {
      setFido2Error(err.message || 'Registrierung fehlgeschlagen.');
    } finally {
      setFido2Busy(false);
    }
  };

  const removeFido2Credential = async (id: number) => {
    if (!window.confirm('Diesen Sicherheitsschlüssel wirklich entfernen?')) return;
    const res = await fetch(`/api/auth/fido2/credentials/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setFido2Credentials(fido2Credentials.filter(c => c.id !== id));
    }
  };

  const startSetup = async () => {
    setError('');
    const res = await fetch('/api/auth/2fa/setup', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setSetupSecret(data.secret);
      const dataUrl = await QRCode.toDataURL(data.otpauthUri, { width: 220, margin: 1 });
      setQrDataUrl(dataUrl);
    } else {
      setError('Setup konnte nicht gestartet werden.');
    }
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await fetch('/api/auth/2fa/enable', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    });
    if (res.ok) {
      const data = await res.json();
      setRecoveryCodes(data.recoveryCodes);
      setEnabled(true);
      setSetupSecret('');
      setQrDataUrl('');
      setCode('');
    } else {
      const data = await res.json().catch(() => null);
      setError(data?.message || 'Ungültiger Code.');
    }
  };

  const disable2fa = async () => {
    if (!window.confirm('Zwei-Faktor-Authentifizierung wirklich deaktivieren?')) return;
    const res = await fetch('/api/auth/2fa/disable', { method: 'POST' });
    if (res.ok) {
      setEnabled(false);
      setRecoveryCodes(null);
    }
  };

  return (
    <div className="container flex-column">
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>Konto-Sicherheit</h1>
        <p>Zwei-Faktor-Authentifizierung für dein eigenes Konto.</p>
      </div>

      {!loading && mfaMandatory && !mfaSatisfied && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '1rem 1.25rem', marginBottom: '1.5rem', background: 'rgba(251, 191, 36, 0.1)', border: '1px solid rgba(251, 191, 36, 0.3)', borderRadius: '0.5rem' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          <span style={{ color: '#facc15', fontSize: '0.9rem' }}>
            Ein Administrator hat Zwei-Faktor-Authentifizierung für alle Konten verpflichtend gemacht. Richte unten Authenticator-App oder Sicherheitsschlüssel ein, um fortzufahren.
          </span>
        </div>
      )}

      <div className="glass-panel" style={{ padding: '2rem' }}>
        <h3 style={{ marginTop: 0 }}>Authenticator-App (TOTP)</h3>

        {loading ? (
          <p style={{ color: '#64748b' }}>Lädt...</p>
        ) : recoveryCodes ? (
          <div>
            <div style={{ padding: '1rem', background: 'rgba(250, 204, 21, 0.1)', border: '1px solid rgba(250, 204, 21, 0.3)', borderRadius: '0.5rem', marginBottom: '1rem' }}>
              <strong style={{ color: '#facc15' }}>Wiederherstellungscodes sichern</strong>
              <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '0.4rem' }}>
                Diese Codes werden nur einmal angezeigt. Jeder Code funktioniert einmalig anstelle des Authenticator-Codes,
                falls du dein Gerät verlierst. Bewahre sie sicher auf.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontFamily: 'monospace', fontSize: '0.95rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem' }}>
              {recoveryCodes.map(rc => <div key={rc}>{rc}</div>)}
            </div>
            <button className="secondary" style={{ marginTop: '1.5rem' }} onClick={() => setRecoveryCodes(null)}>
              Fertig
            </button>
          </div>
        ) : enabled ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
              <span className="badge success">Aktiviert</span>
              <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Dein Konto ist mit einer Authenticator-App abgesichert.</span>
            </div>
            <button
              className="secondary"
              style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: 'none' }}
              onClick={disable2fa}
            >
              Deaktivieren
            </button>
          </div>
        ) : setupSecret ? (
          <form onSubmit={confirmSetup} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
              QR-Code mit deiner Authenticator-App (z. B. Google Authenticator, Microsoft Authenticator, 1Password) scannen,
              oder den Schlüssel manuell eingeben:
            </p>
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR-Code für Authenticator-App" style={{ background: 'white', padding: '0.75rem', borderRadius: '0.5rem', width: 'fit-content' }} />
            )}
            <div style={{ fontFamily: 'monospace', fontSize: '0.9rem', padding: '0.75rem', background: 'rgba(255,255,255,0.05)', borderRadius: '0.375rem', wordBreak: 'break-all' }}>
              {setupSecret}
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem', color: '#94a3b8', fontWeight: 500 }}>
                6-stelliger Code aus der App <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                className="glass-input"
                style={{ width: '100%', padding: '0.85rem', boxSizing: 'border-box' }}
                value={code}
                onChange={e => setCode(e.target.value)}
                required
                autoFocus
              />
            </div>
            {error && <div style={{ color: '#f87171', fontSize: '0.85rem' }}>{error}</div>}
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button type="button" className="secondary" onClick={() => { setSetupSecret(''); setQrDataUrl(''); setCode(''); setError(''); }}>
                Abbrechen
              </button>
              <button type="submit">Bestätigen &amp; aktivieren</button>
            </div>
          </form>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
              <span className="badge" style={{ background: 'rgba(255,255,255,0.1)', color: '#94a3b8' }}>Deaktiviert</span>
              <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                {mfaMandatory && !mfaSatisfied ? 'Pflicht: entweder Authenticator-App oder Sicherheitsschlüssel einrichten.' : 'Kein zweiter Faktor beim Login erforderlich.'}
              </span>
            </div>
            {error && <div style={{ color: '#f87171', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</div>}
            <button onClick={startSetup}>Zwei-Faktor-Authentifizierung aktivieren</button>
          </div>
        )}
      </div>

      <div className="glass-panel" style={{ padding: '2rem', marginTop: '1.5rem' }}>
        <h3 style={{ marginTop: 0 }}>Sicherheitsschlüssel / Passkey (FIDO2)</h3>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
          Melde dich mit einem physischen Sicherheitsschlüssel (z. B. YubiKey) oder integrierter
          Geräte-Authentifizierung (Windows Hello, Touch ID) an, statt Passwort einzugeben.
        </p>

        {loading ? (
          <p style={{ color: '#64748b' }}>Lädt...</p>
        ) : !isWebAuthnSupported() ? (
          <div style={{ color: '#f87171', fontSize: '0.9rem' }}>Dieser Browser unterstützt kein WebAuthn.</div>
        ) : (
          <div>
            {fido2Credentials.length > 0 && (
              <div className="flex-column" style={{ gap: '0.5rem', marginBottom: '1.5rem' }}>
                {fido2Credentials.map(c => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '0.5rem' }}>
                    <div>
                      <div style={{ fontWeight: 500 }}>{c.nickname}</div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Hinzugefügt am {new Date(c.createdAt).toLocaleDateString()}</div>
                    </div>
                    <button
                      className="secondary"
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem', background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: 'none' }}
                      onClick={() => removeFido2Credential(c.id)}
                    >
                      Entfernen
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={addFido2Credential} style={{ display: 'flex', gap: '0.75rem' }}>
              <input
                type="text"
                className="glass-input"
                style={{ flex: 1 }}
                placeholder="Name (z. B. YubiKey Büro)"
                value={newNickname}
                onChange={e => setNewNickname(e.target.value)}
                disabled={fido2Busy}
              />
              <button type="submit" disabled={fido2Busy}>
                {fido2Busy ? 'Warte auf Gerät...' : '+ Hinzufügen'}
              </button>
            </form>
            {fido2Error && <div style={{ color: '#f87171', fontSize: '0.85rem', marginTop: '0.75rem' }}>{fido2Error}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
