import { useMemo } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AuthScreen } from './auth/AuthScreen.tsx'
import { useAuth } from './auth/useAuth.ts'
import { createIntentClient } from './lib/intentClient.ts'
import { supabase } from './lib/supabase.ts'
import { createSupabaseStore } from './lib/supabaseStore.ts'
import type { Account } from './lib/types.ts'
import { Boundary } from './ui/Boundary.tsx'
import { Mark } from './ui/Brand.tsx'
import { Workspace } from './Workspace.tsx'

function SignedIn({ db, account }: { db: SupabaseClient; account: Account }) {
  const store = useMemo(() => createSupabaseStore(db, account.id), [db, account.id])
  const intent = useMemo(() => createIntentClient(async () => (await db.auth.getSession()).data.session?.access_token ?? null), [db])
  return (
    <Workspace account={account} store={store} intent={intent}
      onSignOut={async () => { const { error } = await db.auth.signOut({ scope: 'local' }); if (error) throw error }} />
  )
}

export function App() {
  const auth = useAuth()
  return (
    <Boundary fallback={
      <main className="fatal"><Mark size={40} /><h1>Bir şeyler ters gitti.</h1><p>Kayıtlı kartların yerinde. Sayfayı yenileyince devam edebilirsin.</p>
        <button type="button" className="button button--primary" onClick={() => location.reload()}>Sayfayı yenile</button></main>
    }>
      {auth.status === 'loading' ? <div className="splash" role="status" aria-label="MIORA açılıyor"><Mark size={44} /></div>
        : auth.status === 'in' && supabase ? <SignedIn key={auth.account.id} db={supabase} account={auth.account} />
        : <AuthScreen client={supabase} />}
    </Boundary>
  )
}
