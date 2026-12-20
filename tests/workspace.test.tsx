// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Workspace } from '../src/Workspace.tsx'
import { AuthScreen } from '../src/auth/AuthScreen.tsx'
import { IntentError } from '../src/lib/intentClient.ts'
import type { AnyItem, CanvasStore, IntentClient } from '../src/lib/types.ts'
import type { Proposal } from '../shared/intent.ts'

beforeAll(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.matchMedia = (() => ({ matches: true })) as unknown as typeof matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => localStorage.clear())

const proposal: Proposal = { action: 'create', message: 'Hazır.', widget: { type: 'note', config: { title: 'Fikirler', text: '' } }, layout: null }
function setup(intent: IntentClient, failing = false) {
  let items: AnyItem[] = []
  const store: CanvasStore = {
    list: vi.fn(async () => items),
    insert: vi.fn(async (item) => { if (failing) throw new Error('x'); items = [...items, item] }),
    update: vi.fn(async () => {}),
    remove: vi.fn(async (id) => { items = items.filter((i) => i.id !== id) }),
  }
  render(<Workspace account={{ id: 'u', email: 'a@b.test', name: 'Deniz' }} store={store} intent={intent} onSignOut={async () => {}} />)
  return { store, user: userEvent.setup() }
}
const ask = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText('Ne istediğini yaz'), `${text}{Enter}`)

describe('onay akışı', () => {
  it('yeni kullanıcıya boş tuval gösterir, örnekler yalnızca alanı doldurur', async () => {
    const intent = vi.fn<IntentClient>()
    const { user, store } = setup(intent)
    expect(await screen.findByText(/Burası bomboş/)).toBeVisible()
    await user.click(screen.getByText(/pomodoro sayacı ekle/))
    expect(screen.getByLabelText('Ne istediğini yaz')).toHaveValue('25 dakikalık bir pomodoro sayacı ekle')
    expect(intent).not.toHaveBeenCalled()
    expect(store.insert).not.toHaveBeenCalled()
  })
  it('Vazgeç hiçbir kayıt oluşturmaz', async () => {
    const { user, store } = setup(async () => proposal)
    await ask(user, 'not aç')
    expect(await screen.findByText('Saklayayım mı?')).toBeVisible()
    expect(store.insert).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }))
    expect(screen.queryByText('Saklayayım mı?')).toBeNull()
    expect(store.insert).not.toHaveBeenCalled()
  })
  it('Sakla ve yazılı evet kaydeder', async () => {
    const { user, store } = setup(async () => proposal)
    await ask(user, 'not aç')
    await user.click(await screen.findByRole('button', { name: 'Sakla' }))
    await waitFor(() => expect(store.insert).toHaveBeenCalledTimes(1))
    await ask(user, 'bir not daha')
    await screen.findByText('Saklayayım mı?')
    await ask(user, 'evet')
    await waitFor(() => expect(store.insert).toHaveBeenCalledTimes(2))
  })
  it('AI hatasında mesaj gösterir ve yazılanı korur', async () => {
    const { user } = setup(async () => { throw new IntentError('timeout') })
    await ask(user, 'saat ekle')
    expect(await screen.findByText(/beklenenden uzun sürdü/)).toBeVisible()
    expect(screen.getByLabelText('Ne istediğini yaz')).toHaveValue('saat ekle')
  })
  it('kayıt başarısızsa başarı mesajı vermez, boş tuvale döner', async () => {
    const { user } = setup(async () => proposal, true)
    await ask(user, 'not aç')
    await user.click(await screen.findByRole('button', { name: 'Sakla' }))
    expect(await screen.findByText(/Kaydedemedim/)).toBeVisible()
    expect(screen.queryByText('Tuvaline serildi.')).toBeNull()
    expect(screen.getByText(/Burası bomboş/)).toBeVisible()
  })
})

it('kayıt formu eksikleri alan alan söyler', async () => {
  const signUp = vi.fn()
  render(<AuthScreen client={{ auth: { signUp } } as never} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Hesap aç' }))
  await user.type(screen.getByLabelText('E-posta'), 'deniz')
  await user.type(screen.getByLabelText('Şifre'), 'abc')
  await user.click(screen.getAllByRole('button', { name: 'Hesap aç' })[0]!)
  expect(screen.getByText(/Adres eksik görünüyor/)).toBeVisible()
  expect(screen.getByText(/5 karakter daha/)).toBeVisible()
  expect(signUp).not.toHaveBeenCalled()
})
