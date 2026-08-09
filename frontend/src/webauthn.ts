// Kleine Helfer fuer WebAuthn: der Server (Fido2NetLib) liefert/erwartet Byte-Felder als
// base64url-Strings, der Browser dagegen ArrayBuffer/Uint8Array - dazwischen muss manuell
// konvertiert werden (kein externes Paket wie @simplewebauthn/browser im Einsatz).

function base64urlToBuffer(base64url: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const str = atob(base64);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i);
  return bytes.buffer;
}

function bufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function transformCredentialDescriptor(desc: any) {
  return { ...desc, id: base64urlToBuffer(desc.id) };
}

export function isWebAuthnSupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential;
}

export async function registerFido2Credential(nickname: string): Promise<void> {
  const optionsRes = await fetch('/api/auth/fido2/register/options', { method: 'POST' });
  if (!optionsRes.ok) {
    const data = await optionsRes.json().catch(() => null);
    throw new Error(data?.message || 'Setup konnte nicht gestartet werden.');
  }
  const options = await optionsRes.json();

  const publicKey: CredentialCreationOptions['publicKey'] = {
    ...options,
    challenge: base64urlToBuffer(options.challenge),
    user: { ...options.user, id: base64urlToBuffer(options.user.id) },
    excludeCredentials: (options.excludeCredentials || []).map(transformCredentialDescriptor)
  };

  const credential = await navigator.credentials.create({ publicKey }) as PublicKeyCredential;
  if (!credential) throw new Error('Registrierung abgebrochen.');

  const response = credential.response as AuthenticatorAttestationResponse;
  const attestationResponse = {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      attestationObject: bufferToBase64url(response.attestationObject),
      clientDataJson: bufferToBase64url(response.clientDataJSON)
    }
  };

  const completeRes = await fetch('/api/auth/fido2/register/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attestationResponse, nickname })
  });
  if (!completeRes.ok) {
    const data = await completeRes.json().catch(() => null);
    throw new Error(data?.message || 'Registrierung fehlgeschlagen.');
  }
}

export async function loginWithFido2(username: string): Promise<any> {
  const optionsRes = await fetch('/api/auth/fido2/login/options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username })
  });
  if (!optionsRes.ok) {
    const data = await optionsRes.json().catch(() => null);
    throw new Error(data?.message || 'Anmeldung nicht möglich.');
  }
  const { requestId, options } = await optionsRes.json();

  const publicKey: CredentialRequestOptions['publicKey'] = {
    ...options,
    challenge: base64urlToBuffer(options.challenge),
    allowCredentials: (options.allowCredentials || []).map(transformCredentialDescriptor)
  };

  const assertion = await navigator.credentials.get({ publicKey }) as PublicKeyCredential;
  if (!assertion) throw new Error('Anmeldung abgebrochen.');

  const response = assertion.response as AuthenticatorAssertionResponse;
  const assertionResponse = {
    id: assertion.id,
    rawId: bufferToBase64url(assertion.rawId),
    type: assertion.type,
    response: {
      authenticatorData: bufferToBase64url(response.authenticatorData),
      signature: bufferToBase64url(response.signature),
      clientDataJson: bufferToBase64url(response.clientDataJSON),
      userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : null
    }
  };

  const completeRes = await fetch('/api/auth/fido2/login/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId, assertionResponse })
  });
  if (!completeRes.ok) {
    const data = await completeRes.json().catch(() => null);
    throw new Error(data?.message || 'Anmeldung fehlgeschlagen.');
  }
  return completeRes.json();
}
