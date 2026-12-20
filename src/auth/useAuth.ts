import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase.ts'
import type { Account } from '../lib/types.ts'

type AuthState = { status: 'loading' | 'out' } | { status: 'in'; account: Account }

function toAccount({ user }: Session): Account {
  const email = user.email ?? ''
  const name: unknown = user.user_metadata.name
  return { id: user.id, email, name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : email.split('@')[0]! }
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: supabase ? 'loading' : 'out' })
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState((old) => {
        if (!session) return { status: 'out' }
        // Belirteç yenilenince tuvali baştan kurmamak için aynı hesabı koru.
        if (old.status === 'in' && old.account.id === session.user.id) return old
        return { status: 'in', account: toAccount(session) }
      })
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return state
}
