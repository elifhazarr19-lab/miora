import { createClient } from '@supabase/supabase-js'
import { widgetSchema } from '../shared/widgets.ts'
import { IntentFailure } from './errors.ts'
import type { OwnedWidget } from './plan.ts'

export interface Session { userId: string; widgets(): Promise<OwnedWidget[]> }
/** Geçersiz veya süresi dolmuş belirteçte null döner. */
export type Authenticate = (token: string) => Promise<Session | null>

const MAX_WIDGETS = 60
const DB_TIMEOUT = 8_000

export function createAuthenticate(url: string, publishableKey: string): Authenticate {
  return async (token) => {
    // Kullanıcının kendi belirteciyle bağlanılır: kartları RLS süzer, yönetici anahtarı yoktur.
    const db = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        headers: { Authorization: `Bearer ${token}` },
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(DB_TIMEOUT) }),
      },
    })
    const { data, error } = await db.auth.getUser(token)
    if (error) {
      if (error.status && error.status >= 400 && error.status < 500 && error.status !== 429) return null
      throw new IntentFailure('unavailable', 'auth_service')
    }
    return {
      userId: data.user.id,
      async widgets() {
        const { data: rows, error: failed } = await db.from('widgets').select('id,type,config').order('created_at').limit(MAX_WIDGETS)
        if (failed) throw new IntentFailure('unavailable', `db:${failed.code}`)
        return rows.flatMap((row) => {
          const widget = widgetSchema.safeParse({ type: row.type, config: row.config })
          return widget.success ? [{ id: row.id as string, widget: widget.data }] : []
        })
      },
    }
  }
}
