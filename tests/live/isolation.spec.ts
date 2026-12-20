/**
 * CANLI test: gerçek Supabase projesinde, gerçek kullanıcı oturumlarıyla (JWT) çalışır.
 * Çalıştırma: npm run test:live
 * Şifreler her çalıştırmada rastgele üretilir, hiçbir yere yazılmaz. Kartlar sonda silinir;
 * "miora-deneme-" ile başlayan iki hesap panelden silinir, çünkü hesap silmek gizli anahtar ister.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { expect, test, type Page, type Request } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

process.loadEnvFile('.env.local')
const url = process.env.VITE_SUPABASE_URL!
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY!
const connect = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

// Projenin kendi alan adı: kimsenin posta kutusu değildir ve doğrulama kapalı olduğu için posta da gönderilmez.
const stamp = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`
const person = (name: string) => ({ name, email: `miora-deneme-${name.toLowerCase()}-${stamp}@${new URL(url).hostname}`, password: randomBytes(18).toString('base64url') })
const ada = person('Ada')
const bora = person('Bora')

const note = (id: string, owner: string, title: string) => ({
  id, user_id: owner, type: 'note', config: { title, text: 'Canlı deneme' },
  position: { lg: { x: 0, y: 0 }, sm: { x: 0, y: 0 } }, size: { lg: { w: 3, h: 5 }, sm: { w: 4, h: 5 } },
})
const ids = async (db: SupabaseClient) => {
  const { data, error } = await db.from('widgets').select('id')
  expect(error).toBeNull()
  return data!.map((r) => r.id as string)
}

/** Formu gönderir. Reddedilirse sunucunun kodunu bildirir ve şifreyi siler: Playwright hata raporuna form değerlerini yazar. */
async function submit(page: Page, button: string, path: string) {
  const sent = (r: Request) => r.url().includes(path) && r.method() === 'POST'
  const broken = page.waitForEvent('requestfailed', { predicate: sent, timeout: 20_000 }).then((r) => `ağ hatası: ${r.failure()?.errorText}`, () => 'yanıt yok')
  const answered = page.waitForEvent('requestfinished', { predicate: sent, timeout: 20_000 })
    .then(async (r) => {
      const res = (await r.response())!
      const body = res.ok() ? null : await res.json().catch(() => null) as { error_code?: string; code?: unknown; msg?: string } | null
      return res.ok() ? 'kabul' : `ret: HTTP ${res.status()} ${body?.error_code ?? body?.code ?? ''} ${body?.msg ?? ''}`
    }, () => 'yanıt yok')
  await page.getByRole('button', { name: button }).click()
  const result = await Promise.race([answered, broken])
  if (result !== 'kabul') await page.getByLabel('Şifre', { exact: true }).fill('')
  expect(result).toBe('kabul')
}

async function register(page: Page, who: typeof ada) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Hesap aç' }).click()
  await page.getByLabel('Adın').fill(who.name)
  await page.getByLabel('E-posta').fill(who.email)
  await page.getByLabel('Şifre', { exact: true }).fill(who.password)
  await submit(page, 'Hesap aç', '/auth/v1/signup')
  await expect(page.getByRole('heading', { name: new RegExp(`, ${who.name}$`) })).toBeVisible()
}

test.describe.configure({ mode: 'serial' })
test.describe('canlı Supabase', () => {
  const a = connect()
  const b = connect()
  const cardA = randomUUID()
  const cardB = randomUUID()
  let idA = ''
  let idB = ''
  let page: Page
  const problems: string[] = []

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage()
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  })
  test.afterAll(async () => {
    // Her kullanıcı yalnızca kendi deneme kartını siler.
    await a.from('widgets').delete().eq('id', cardA)
    await b.from('widgets').delete().eq('id', cardB)
    await page.close()
  })

  test('A ve B uygulamadan kayıt olur, ikisinin de tuvali boştur', async ({ browser }) => {
    await register(page, ada)
    await expect(page.getByRole('heading', { name: /Burası bomboş/ })).toBeVisible()
    const other = await browser.newPage()
    await register(other, bora)
    await expect(other.getByRole('heading', { name: /Burası bomboş/ })).toBeVisible()
    await other.close()
  })

  test('kısa şifre sunucu tarafından da reddedilir', async () => {
    const { data, error } = await connect().auth.signUp({ email: person('Kisa').email, password: randomBytes(5).toString('hex').slice(0, 7) })
    expect(error?.code).toBe('weak_password')
    expect(data.user).toBeNull()
  })

  test('A ve B kendi kartını ekler ve okur; birbirininkini okuyamaz', async () => {
    const inA = await a.auth.signInWithPassword(ada)
    const inB = await b.auth.signInWithPassword(bora)
    expect([inA.error, inB.error]).toEqual([null, null])
    idA = inA.data.user!.id
    idB = inB.data.user!.id
    expect((await a.from('widgets').insert(note(cardA, idA, 'A kartı'))).error).toBeNull()
    expect((await b.from('widgets').insert(note(cardB, idB, 'B kartı'))).error).toBeNull()
    expect(await ids(a)).toEqual([cardA])
    expect(await ids(b)).toEqual([cardB])
    expect((await a.from('widgets').select('id').eq('id', cardB)).data).toEqual([])
    expect((await b.from('widgets').select('id').eq('id', cardA)).data).toEqual([])
  })

  test('A, B\'nin kartını güncelleyemez ve silemez', async () => {
    expect((await a.from('widgets').update({ pinned: true }).eq('id', cardB).select('id')).data).toEqual([])
    expect((await a.from('widgets').delete().eq('id', cardB).select('id')).data).toEqual([])
    expect((await b.from('widgets').select('id,pinned,config')).data).toMatchObject([{ id: cardB, pinned: false, config: { title: 'B kartı' } }])
  })

  test('A, B adına kart ekleyemez ve kendi kartının sahibini değiştiremez', async () => {
    const forged = await a.from('widgets').insert(note(randomUUID(), idB, 'Sahte'))
    expect(forged.error?.code).toBe('42501')
    expect(forged.error?.message).toMatch(/row-level security/)
    const given = await a.from('widgets').update({ user_id: idB }).eq('id', cardA)
    expect(given.error?.code).toBe('42501')
    expect(await ids(b)).toEqual([cardB])
  })

  test('giriş yapmamış istemci okuyamaz ve ekleyemez', async () => {
    const guest = connect()
    expect((await guest.from('widgets').select('id')).error?.code).toBe('42501')
    expect((await guest.from('widgets').insert(note(randomUUID(), idA, 'Misafir'))).error?.code).toBe('42501')
  })

  test('arayüz: A yalnızca kendi kartını görür; sabitleme yenilemeden ve yeniden girişten sonra durur', async () => {
    const card = page.locator('.react-grid-item', { has: page.getByRole('heading', { name: 'A kartı', exact: true }) })
    await page.reload()
    await expect(card).toBeVisible()
    await expect(page.locator('.react-grid-item')).toHaveCount(1)
    await card.getByRole('button', { name: 'Kart seçenekleri' }).click()
    await page.getByRole('menuitem', { name: 'Yerine sabitle' }).click()
    await expect(page.getByText('Kart yerine sabitlendi.')).toBeVisible()
    await page.reload()
    await expect(card.getByLabel('Sabitlendi')).toBeVisible()

    await page.getByRole('button', { name: 'Hesap', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Çıkış yap' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Çıkış yap' }).click()
    await expect(page.getByRole('heading', { name: 'Tuvaline dön' })).toBeVisible()
    await page.getByLabel('E-posta').fill(ada.email)
    await page.getByLabel('Şifre', { exact: true }).fill(ada.password)
    await submit(page, 'Giriş yap', '/auth/v1/token')
    await expect(card.getByLabel('Sabitlendi')).toBeVisible()
    expect(problems).toEqual([])
  })
})
