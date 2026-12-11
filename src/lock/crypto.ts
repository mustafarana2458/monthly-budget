// PIN hashing with Web Crypto PBKDF2. Only the salt + derived hash are stored, never the PIN.

export interface PinRecord {
  algo: 'PBKDF2-SHA256'
  iterations: number
  salt: string // base64
  hash: string // base64, 256-bit derived key
  length: number // digits, so the lock screen can show the right number of dots
}

const ITERATIONS = 310_000

export const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

export const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)
  return new Uint8Array(bits)
}

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin)

export async function hashPin(pin: string): Promise<PinRecord> {
  if (!isValidPin(pin)) throw new Error('PIN must be 4 to 6 digits')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(pin, salt, ITERATIONS)
  return { algo: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: toB64(salt), hash: toB64(hash), length: pin.length }
}

/** Constant-time comparison of the derived key. */
export async function verifyPin(pin: string, rec: PinRecord): Promise<boolean> {
  if (!isValidPin(pin)) return false
  const got = await derive(pin, fromB64(rec.salt), rec.iterations)
  const want = fromB64(rec.hash)
  if (got.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i]
  return diff === 0
}

/** Web Crypto needs a secure context (HTTPS or localhost). */
export const cryptoAvailable = () => typeof crypto !== 'undefined' && !!crypto.subtle
