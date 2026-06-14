'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getAuthSession, refreshMe, clearSession, type AuthSession } from '@/lib/auth'

interface AuthContextValue {
  session: AuthSession | null
  loading: boolean
  signOut: () => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  loading: true,
  signOut: () => {},
  refresh: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    // Try local storage first for instant render
    const cached = getAuthSession()
    if (cached) setSession(cached)

    // Validate token against server
    const fresh = await refreshMe()
    setSession(fresh)
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const signOut = () => {
    clearSession()
    setSession(null)
    window.location.href = '/login'
  }

  const refresh = async () => { await load() }

  return (
    <AuthContext.Provider value={{ session, loading, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() { return useContext(AuthContext) }
