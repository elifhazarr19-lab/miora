/**
 * Göç dosyasını gerçek PostgreSQL'de (PGlite) çalıştırır ve kullanıcı ayrımını sınar.
 * auth şeması Supabase'in en küçük taklididir; canlı projeyi ayrıca denemek gerekir.
 */
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const migration = readFileSync('supabase/migrations/0001_widgets.sql', 'utf8')
let db: PGlite

/** Bir isteği Supabase'in yaptığı gibi, o kullanıcının rolü ve kimliğiyle çalıştırır. */
const as = (role: 'anon' | 'authenticated', user: string | null, sql: string) =>
  db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? ''])
    await tx.exec(`set local role ${role}`)
    return tx.query<{ id: string; title: string }>(sql)
  })
const add = (owner: string, type = 'note', config = '{"title":"Gizli"}') =>
  `insert into public.widgets (user_id, type, config, position, size) values ('${owner}', '${type}', '${config}', '{}', '{}') returning id`
const count = async (user: string) => (await as('authenticated', user, 'select id from public.widgets')).rows.length

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    -- En kötü durum: proje yeni tabloları varsayılan olarak herkese açıyor.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `)
  await db.exec(migration)
  await as('authenticated', A, add(A))
}, 30_000)
afterAll(() => db.close())

describe('RLS', () => {
  it('kullanıcı kendi kartını görür, başkası göremez', async () => {
    expect(await count(A)).toBe(1)
    expect(await count(B)).toBe(0)
  })
  it('başkasının kartı güncellenemez ve silinemez', async () => {
    expect((await as('authenticated', B, `update public.widgets set pinned = true returning id`)).rows).toHaveLength(0)
    expect((await as('authenticated', B, `delete from public.widgets returning id`)).rows).toHaveLength(0)
    expect(await count(A)).toBe(1)
  })
  it('başkası adına kart eklenemez, kartın sahibi değiştirilemez', async () => {
    await expect(as('authenticated', B, add(A))).rejects.toThrow(/row-level security/)
    await expect(as('authenticated', A, `update public.widgets set user_id = '${B}'`)).rejects.toThrow(/permission denied/)
  })
  it('giriş yapmamış ziyaretçi hiçbir şey yapamaz', async () => {
    for (const sql of ['select id from public.widgets', add(A), 'delete from public.widgets', 'update public.widgets set pinned = true']) {
      await expect(as('anon', null, sql)).rejects.toThrow(/permission denied/)
    }
  })
  it('tabloyu topluca boşaltma yetkisi yok', async () => {
    await expect(as('authenticated', A, 'truncate public.widgets')).rejects.toThrow(/permission denied/)
  })
  it('kullanıcı kendi kartını ekler, günceller ve siler', async () => {
    const { rows } = await as('authenticated', A, add(A))
    const id = rows[0]!.id
    expect((await as('authenticated', A, `update public.widgets set config = '{"title":"Yeni"}' where id = '${id}' returning id`)).rows).toHaveLength(1)
    expect((await as('authenticated', A, `delete from public.widgets where id = '${id}' returning id`)).rows).toHaveLength(1)
  })
  it('kimliği boş bir oturum hiçbir kart göremez ve ekleyemez', async () => {
    expect((await as('authenticated', null, 'select id from public.widgets')).rows).toHaveLength(0)
    await expect(as('authenticated', null, add(A))).rejects.toThrow(/row-level security/)
  })
})

describe('fiilen oluşan izinler (PostgreSQL kataloğu)', () => {
  const one = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  it('RLS açık ve her işlemin tek kuralı var; hepsi yalnızca authenticated için', async () => {
    expect(await one(`select relrowsecurity as rls from pg_class where oid = 'public.widgets'::regclass`)).toEqual([{ rls: true }])
    const policies = await one(`select cmd, roles::text as roles, permissive, coalesce(qual, '') || coalesce(with_check, '') as rule from pg_policies where tablename = 'widgets' order by cmd`)
    expect(policies.map((p) => [p.cmd, p.roles])).toEqual(['DELETE', 'INSERT', 'SELECT', 'UPDATE'].map((c) => [c, '{authenticated}']))
    for (const p of policies) expect(p.rule).toMatch(/auth\.uid\(\).*= user_id/)
  })
  it('anon ve PUBLIC için hiçbir tablo, sütun veya fonksiyon izni kalmaz', async () => {
    expect(await one(`select grantee, privilege_type from information_schema.table_privileges where table_name = 'widgets' and grantee in ('anon', 'PUBLIC')`)).toEqual([])
    expect(await one(`select grantee, column_name from information_schema.column_privileges where table_name = 'widgets' and grantee in ('anon', 'PUBLIC')`)).toEqual([])
    expect(await one(`select has_function_privilege('anon', 'public.touch_updated_at()', 'execute') as anon, has_function_privilege('authenticated', 'public.touch_updated_at()', 'execute') as auth`)).toEqual([{ anon: false, auth: false }])
  })
  it('authenticated yalnızca gereken izinlere sahip', async () => {
    const table = await one(`select privilege_type as p from information_schema.table_privileges where table_name = 'widgets' and grantee = 'authenticated' order by 1`)
    expect(table.map((r) => r.p)).toEqual(['DELETE', 'SELECT'])
    const columns = async (kind: string) => (await one(`select column_name as c from information_schema.column_privileges where table_name = 'widgets' and grantee = 'authenticated' and privilege_type = '${kind}' order by 1`)).map((r) => r.c)
    expect(await columns('INSERT')).toEqual(['config', 'id', 'pinned', 'position', 'size', 'type', 'user_id'])
    expect(await columns('UPDATE')).toEqual(['config', 'pinned', 'position', 'size', 'type'])
  })
})

it('ikinci kez çalıştırma hata verir ama veriyi ve kuralları değiştirmez', async () => {
  const snapshot = async () => JSON.stringify([
    (await db.query('select * from public.widgets order by id')).rows,
    (await db.query(`select policyname, cmd, qual, with_check from pg_policies where tablename = 'widgets' order by 1`)).rows,
    (await db.query(`select relrowsecurity, relacl::text from pg_class where oid = 'public.widgets'::regclass`)).rows,
  ])
  const before = await snapshot()
  await expect(db.exec(migration)).rejects.toThrow(/already exists/)
  await db.exec('rollback')
  expect(await snapshot()).toBe(before)
})

describe('tablo kısıtları', () => {
  it('izin listesi dışındaki türü ve nesne olmayan içeriği reddeder', async () => {
    await expect(as('authenticated', A, add(A, 'html'))).rejects.toThrow(/widgets_type_allowed/)
    await expect(as('authenticated', A, add(A, 'note', '[]'))).rejects.toThrow(/widgets_config_shape/)
    await expect(as('authenticated', A, add(A, 'note', JSON.stringify({ t: 'x'.repeat(70_000) })))).rejects.toThrow(/widgets_config_shape/)
  })
  it('güncelleme zamanı kendiliğinden ilerler', async () => {
    const { rows } = await as('authenticated', A, `update public.widgets set pinned = true returning (updated_at > created_at) as title, id`)
    expect(rows).toMatchObject([{ title: true }])
  })
  it('hesap silinince kartları da silinir', async () => {
    await as('authenticated', B, add(B))
    await db.query('delete from auth.users where id = $1', [B])
    expect((await db.query('select 1 from public.widgets where user_id = $1', [B])).rows).toHaveLength(0)
  })
})
