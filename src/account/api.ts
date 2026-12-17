// Small fetch wrapper for the Paisa API (same origin: /api/*). Cookies carry the session.

export class ApiError extends Error {
  /** 0 = no network / server unreachable */
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
  get offline() {
    return this.status === 0
  }
}

const FRIENDLY: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match.',
  USER_ALREADY_EXISTS: 'An account with this email already exists. Try logging in.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account with this email already exists. Try logging in.',
  EMAIL_NOT_VERIFIED: 'Please verify your email first. We just sent you a new link.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters for your password.',
  PASSWORD_TOO_LONG: 'That password is too long.',
  INVALID_PASSWORD: 'That password is not right.',
  INVALID_TOKEN: 'This link is invalid or has expired. Please ask for a new one.',
  TOO_MANY_REQUESTS: 'Too many attempts. Please wait a minute and try again.',
}

export async function api<T = unknown>(path: string, opts: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      credentials: 'same-origin',
      headers: opts.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
      cache: 'no-store',
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'OFFLINE', "You're offline. Check your connection and try again.")
  }
  const text = await res.text()
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const j = (json ?? {}) as { code?: string; message?: string; error?: string }
    const code = j.code ?? (res.status === 429 ? 'TOO_MANY_REQUESTS' : `HTTP_${res.status}`)
    const msg = FRIENDLY[code] ?? j.message ?? j.error ?? (res.status >= 500 ? 'The server had a problem. Please try again.' : 'Something went wrong.')
    throw new ApiError(res.status, code, msg)
  }
  return json as T
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.')
