// Who is signed in. The last known user is cached on the device so the app opens (and works)
// offline; the server is asked again whenever we're online.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadJSON, removeKey, saveJSON } from '../lib/storage'
import { ApiError, api } from './api'

export const AUTH_KEY = 'paisa:auth'

export interface AuthUser {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image?: string | null
  plan?: string
  trialEndsAt?: string | null
}

type Status = 'loading' | 'signedOut' | 'signedIn'

interface AuthCtx {
  status: Status
  user: AuthUser | null
  /** Ask the server who is signed in (after login, verification, name change…). */
  refresh: () => Promise<AuthUser | null>
  signIn: (email: string, password: string) => Promise<void>
  signUp: (name: string, email: string, password: string) => Promise<void>
  /** Ends the session on the server and forgets the user here. Local data is handled by the sync layer. */
  endSession: () => Promise<void>
  /** The session is gone (expired, revoked, account deleted). */
  markSignedOut: () => void
  setUser: (u: AuthUser) => void
}

const Ctx = createContext<AuthCtx | null>(null)

const origin = () => window.location.origin

export function AuthProvider({ children }: { children: ReactNode }) {
  const cached = loadJSON<AuthUser>(AUTH_KEY)
  const [user, setUserState] = useState<AuthUser | null>(cached)
  const [status, setStatus] = useState<Status>(cached ? 'signedIn' : 'loading')

  const setUser = useCallback((u: AuthUser) => {
    setUserState(u)
    saveJSON(AUTH_KEY, u)
    setStatus('signedIn')
  }, [])

  const markSignedOut = useCallback(() => {
    removeKey(AUTH_KEY)
    setUserState(null)
    setStatus('signedOut')
  }, [])

  const refresh = useCallback(async () => {
    try {
      const s = await api<{ user: AuthUser } | null>('/api/auth/get-session')
      if (s?.user && s.user.emailVerified) {
        setUser(s.user)
        return s.user
      }
      markSignedOut()
      return null
    } catch (err) {
      // Offline or server down: keep whatever we had (cached user = keep working offline).
      if (err instanceof ApiError && err.offline) {
        setStatus((st) => (st === 'loading' ? (loadJSON(AUTH_KEY) ? 'signedIn' : 'signedOut') : st))
        return loadJSON<AuthUser>(AUTH_KEY)
      }
      if (err instanceof ApiError && err.status === 401) markSignedOut()
      else setStatus((st) => (st === 'loading' ? 'signedOut' : st))
      return null
    }
  }, [markSignedOut, setUser])

  useEffect(() => {
    void refresh()
    const online = () => void refresh()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [refresh])

  const signIn = useCallback(
    async (email: string, password: string) => {
      await api('/api/auth/sign-in/email', { body: { email: email.trim(), password, rememberMe: true, callbackURL: `${origin()}/` } })
      const u = await refresh()
      if (!u) throw new ApiError(401, 'SESSION', 'Could not start your session. Please try again.')
    },
    [refresh],
  )

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    await api('/api/auth/sign-up/email', { body: { name: name.trim(), email: email.trim(), password, callbackURL: `${origin()}/` } })
  }, [])

  const endSession = useCallback(async () => {
    try {
      await api('/api/auth/sign-out', { body: {} })
    } catch {
      /* offline: the cookie expires on its own; we still forget the user here */
    }
    markSignedOut()
  }, [markSignedOut])

  const value = useMemo<AuthCtx>(
    () => ({ status, user, refresh, signIn, signUp, endSession, markSignedOut, setUser }),
    [status, user, refresh, signIn, signUp, endSession, markSignedOut, setUser],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** Which sign-in options the server offers (Google only when its keys are set). */
let configCache: { google: boolean } | null = null
export async function getAuthConfig(): Promise<{ google: boolean }> {
  if (configCache) return configCache
  try {
    configCache = await api<{ google: boolean }>('/api/config')
    return configCache
  } catch {
    return { google: false }
  }
}

export async function startGoogleSignIn() {
  const r = await api<{ url?: string }>('/api/auth/sign-in/social', {
    body: { provider: 'google', callbackURL: `${origin()}/`, errorCallbackURL: `${origin()}/login`, newUserCallbackURL: `${origin()}/` },
  })
  if (r?.url) window.location.href = r.url
}
