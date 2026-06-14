'use client'

const TOKEN_KEY = 'nexamind_token'
const USER_KEY  = 'nexamind_user'
const ORG_KEY   = 'nexamind_org'
const WEBSITE_KEY = 'nexamind_website'

const API = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000'

export interface AuthUser {
  id: string
  name: string | null
  email: string
  role: string
  avatarUrl?: string | null
}

export interface AuthOrg {
  id: string
  name: string
  slug: string
  plan: string
}

export interface AuthWebsite {
  id: string
  sdkKey: string
  domain: string
  mode: string
  name: string
}

export interface AuthSession {
  token: string
  user: AuthUser
  org: AuthOrg | null
  website: AuthWebsite | null
}

// ── Storage helpers ───────────────────────────────────────────────────────────

function isBrowser() { return typeof window !== 'undefined' }

export function getToken(): string | null {
  if (!isBrowser()) return null
  return localStorage.getItem(TOKEN_KEY)
}

export function getAuthSession(): AuthSession | null {
  if (!isBrowser()) return null
  const token = localStorage.getItem(TOKEN_KEY)
  const user  = localStorage.getItem(USER_KEY)
  const org   = localStorage.getItem(ORG_KEY)
  const website = localStorage.getItem(WEBSITE_KEY)
  if (!token || !user) return null
  try {
    return {
      token,
      user: JSON.parse(user) as AuthUser,
      org: org ? JSON.parse(org) as AuthOrg : null,
      website: website ? JSON.parse(website) as AuthWebsite : null,
    }
  } catch { return null }
}

function saveSession(session: AuthSession) {
  localStorage.setItem(TOKEN_KEY, session.token)
  localStorage.setItem(USER_KEY, JSON.stringify(session.user))
  if (session.org) localStorage.setItem(ORG_KEY, JSON.stringify(session.org))
  if (session.website) localStorage.setItem(WEBSITE_KEY, JSON.stringify(session.website))
}

export function clearSession() {
  if (!isBrowser()) return
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(ORG_KEY)
  localStorage.removeItem(WEBSITE_KEY)
}

// ── API calls ─────────────────────────────────────────────────────────────────

export async function login(email: string, password: string): Promise<AuthSession> {
  const res = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Login failed' })) as { error?: string }
    throw new Error(err.error ?? 'Login failed')
  }
  const session = await res.json() as AuthSession
  saveSession(session)
  return session
}

export async function register(payload: {
  name: string; email: string; password: string; orgName: string; domain: string
}): Promise<AuthSession> {
  const res = await fetch(`${API}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Registration failed' })) as { error?: string }
    throw new Error(err.error ?? 'Registration failed')
  }
  const session = await res.json() as AuthSession
  saveSession(session)
  return session
}

export async function refreshMe(): Promise<AuthSession | null> {
  const token = getToken()
  if (!token) return null
  try {
    const res = await fetch(`${API}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) { clearSession(); return null }
    const data = await res.json() as Omit<AuthSession, 'token'>
    const session = { ...data, token }
    saveSession(session)
    return session
  } catch { return null }
}

export function logout() {
  clearSession()
  window.location.href = '/login'
}
