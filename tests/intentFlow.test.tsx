// @vitest-environment jsdom
/** Uçtan uca onay akışı: arayüz → istemci → gerçek uç nokta kodu. Yalnızca model, oturum ve depo sahtedir. */
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Workspace } from '../src/Workspace.tsx'
import { createIntentClient } from '../src/lib/intentClient.ts'
import { addItem } from '../src/lib/items.ts'
import type { AnyItem, CanvasItem, CanvasStore } from '../src/lib/types.ts'
import { createHandler } from '../server/handler.ts'
import { createLimiter } from '../server/limiter.ts'
import { golden } from './golden.ts'

beforeAll(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.matchMedia = (() => ({ matches: true })) as unknown as typeof matchMedia
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => localStorage.clear())

function setup(name: string) {
  const c = golden.cases.find((x) => x.name === name)!
  let items: AnyItem[] = []
  for (const w of c.widgets) items = addItem(items, w.id, w.widget, null)
  const store = {
    list: vi.fn(async () => items),
    insert: vi.fn<CanvasStore['insert']>(async () => {}),
    update: vi.fn<CanvasStore['update']>(async () => {}),
    remove: vi.fn<CanvasStore['remove']>(async () => {}),
  }
  const handler = createHandler({
    authenticate: async () => ({ userId: 'u', widgets: async () => c.widgets }),
    generate: async () => JSON.stringify(c.modelOutput),
    limiter: createLimiter(), now: () => Date.parse(golden.now), log: () => {},
  })
  // jsdom'un Request'i farklıdır; uç nokta yalnızca bu iki alanı okur.
  const intent = createIntentClient(async () => 'belirtec', async (_, init) =>
    handler({ headers: new Headers(init!.headers), text: async () => String(init!.body), signal: new AbortController().signal } as Request))
  render(<Workspace account={{ id: 'u', email: 'a@b.test', name: 'Deniz' }} store={store} intent={intent} onSignOut={async () => {}} />)
  const user = userEvent.setup()
  const ask = async (text = c.prompt) => user.type(await screen.findByLabelText('Ne istediğini yaz'), `${text}{Enter}`)
  const untouched = () => { for (const f of [store.insert, store.update, store.remove]) expect(f).not.toHaveBeenCalled() }
  return { c, store, user, ask, untouched }
}

it('CREATE: önizleme kayıt yapmaz, "hayır" hiçbir şey oluşturmaz', async () => {
  const { ask, untouched } = setup('countdown')
  await ask()
  expect(await screen.findByText('Saklayayım mı?')).toBeVisible()
  untouched()
  await ask('hayır')
  await waitFor(() => expect(screen.queryByText('Saklayayım mı?')).toBeNull())
  untouched()
})
it('CREATE: "evet" doğrulanmış kartı bir kez kaydeder', async () => {
  const { ask, store } = setup('pomodoro')
  await ask()
  await screen.findByText('Saklayayım mı?')
  await ask('evet')
  await waitFor(() => expect(store.insert).toHaveBeenCalledTimes(1))
  expect(store.insert.mock.calls[0]![0] as CanvasItem).toMatchObject({ type: 'pomodoro', config: { focusMinutes: 25, breakMinutes: 5 } })
})
it('UPDATE: önizler, onaydan sonra yalnızca hedef kartı değiştirir', async () => {
  const { ask, store, user, c, untouched } = setup('update')
  await ask()
  await screen.findByText('Saklayayım mı?')
  untouched()
  await user.click(screen.getByRole('button', { name: 'Sakla' }))
  await waitFor(() => expect(store.update).toHaveBeenCalled())
  const changed = store.update.mock.calls.filter(([, patch]) => patch.widget)
  expect(changed).toHaveLength(1)
  expect(changed[0]![0]).toBe(c.widgets[0]!.id)
  expect(changed[0]![1].widget).toMatchObject({ type: 'countdown', config: { title: 'Final sınavı', showProgress: true } })
  expect(store.insert).not.toHaveBeenCalled()
})
it('DELETE: ayrıca sorar, onaydan sonra yalnızca hedef kartı siler', async () => {
  const { ask, store, user, c, untouched } = setup('delete')
  await ask()
  await screen.findByText('Sileyim mi?')
  untouched()
  await user.click(screen.getByRole('button', { name: 'Sil' }))
  await waitFor(() => expect(store.remove.mock.calls).toEqual([[c.widgets[1]!.id]]))
})
it('DELETE: silme kaydedilirken pencere "kartı bulamadım" demez', async () => {
  const { ask, store, user } = setup('delete')
  let finish = () => {}
  store.remove.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
  await ask()
  await screen.findByText('Sileyim mi?')
  await user.click(screen.getByRole('button', { name: 'Sil' }))
  await waitFor(() => expect(store.remove).toHaveBeenCalledTimes(1))
  expect(screen.getByRole('button', { name: 'Kaydediliyor…' })).toBeDisabled()
  expect(screen.queryByText(/tuvalde bulamadım/)).toBeNull()
  finish()
  await waitFor(() => expect(screen.queryByLabelText('Silme onayı')).toBeNull())
})
it.each(['clarify-tarih', 'unsupported'])('%s: onay sorusu ve kayıt yok', async (name) => {
  const { ask, c, untouched } = setup(name)
  await ask()
  expect(await screen.findByText(c.expected.message)).toBeVisible()
  expect(screen.queryByText('Saklayayım mı?')).toBeNull()
  untouched()
})
it('gizlilik ayrıntısı ücretsiz katmanı ve yazılmaması gerekenleri söyler', async () => {
  const { user } = setup('unsupported')
  await user.click(await screen.findByRole('button', { name: 'Ayrıntı' }))
  expect(await screen.findByText(/ürünlerini geliştirmek için kullanabilir/)).toBeInTheDocument()
  expect(screen.getByText(/T\.C\. kimlik numarası/)).toBeInTheDocument()
})
