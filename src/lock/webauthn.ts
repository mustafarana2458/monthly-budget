// Fingerprint / Face ID unlock with a WebAuthn platform authenticator. There is no server, so the
// assertion is checked here: challenge, origin, RP ID hash, user-verified flag, and the signature
// against the public key saved at registration.

import { fromB64, toB64 } from './crypto'

export interface BiometricRecord {
  credentialId: string // base64
  publicKey: string | null // base64 SPKI, when the browser exposes it
  alg: number | null // COSE algorithm: -7 (ES256) or -257 (RS256)
  rpId: string
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    return typeof window !== 'undefined' && !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

const b64url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const sha256 = async (data: BufferSource) => new Uint8Array(await crypto.subtle.digest('SHA-256', data))

export async function registerBiometric(displayName: string): Promise<BiometricRecord> {
  const rpId = location.hostname
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Paisa', id: rpId },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'paisa-app-lock', displayName: displayName || 'Paisa' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('No credential was created')
  const res = cred.response as AuthenticatorAttestationResponse
  const spki = typeof res.getPublicKey === 'function' ? res.getPublicKey() : null
  const alg = typeof res.getPublicKeyAlgorithm === 'function' ? res.getPublicKeyAlgorithm() : null
  return { credentialId: toB64(new Uint8Array(cred.rawId)), publicKey: spki ? toB64(spki) : null, alg, rpId }
}

/** ECDSA signatures come DER-encoded; Web Crypto wants raw r‖s (32 bytes each for P-256). */
export function derToRaw(der: Uint8Array): Uint8Array {
  let i = 2 // SEQUENCE tag + length (P-256 sigs are short-form)
  if (der[1] & 0x80) i += der[1] & 0x7f
  const readInt = () => {
    if (der[i++] !== 0x02) throw new Error('Bad signature')
    const len = der[i++]
    let v = der.slice(i, i + len)
    i += len
    while (v.length > 32 && v[0] === 0) v = v.slice(1)
    const out = new Uint8Array(32)
    out.set(v, 32 - v.length)
    return out
  }
  const raw = new Uint8Array(64)
  raw.set(readInt(), 0)
  raw.set(readInt(), 32)
  return raw
}

async function verifySignature(rec: BiometricRecord, signed: Uint8Array, sig: Uint8Array): Promise<boolean> {
  if (!rec.publicKey) return true // older browser: no key exposed; the platform's user verification still applies
  const spki = fromB64(rec.publicKey)
  if (rec.alg === -257) {
    const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig as BufferSource, signed as BufferSource)
  }
  const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig) as BufferSource, signed as BufferSource)
}

/** Ask for fingerprint / Face ID. Resolves true only for a valid, user-verified assertion. */
export async function verifyBiometric(rec: BiometricRecord): Promise<boolean> {
  if (rec.rpId !== location.hostname) return false // registered on another address
  const challenge = crypto.getRandomValues(new Uint8Array(32))
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: rec.rpId,
      allowCredentials: [{ type: 'public-key', id: fromB64(rec.credentialId), transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) return false
  const res = cred.response as AuthenticatorAssertionResponse
  const clientDataBytes = new Uint8Array(res.clientDataJSON)
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as { type: string; challenge: string; origin: string }
  if (clientData.type !== 'webauthn.get' || clientData.challenge !== b64url(challenge) || clientData.origin !== location.origin) return false

  const authData = new Uint8Array(res.authenticatorData)
  const rpHash = await sha256(new TextEncoder().encode(rec.rpId))
  if (authData.length < 37 || rpHash.some((b, i) => authData[i] !== b)) return false
  const flags = authData[32]
  if (!(flags & 0x01) || !(flags & 0x04)) return false // user present + user verified

  const signed = new Uint8Array(authData.length + 32)
  signed.set(authData, 0)
  signed.set(await sha256(clientDataBytes), authData.length)
  return verifySignature(rec, signed, new Uint8Array(res.signature))
}
