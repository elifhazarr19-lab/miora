/** Sunucu testleri: model ve Supabase sahtedir, ağa çıkılmaz. Gerçek Gemini için: npm run smoke:gemini */
import { z } from 'zod'
import { errorCodes, proposalSchema } from '../shared/intent.ts'
import { ERROR_TEXT } from '../src/lib/intentClient.ts'
import { AI_JSON_SCHEMA, aiOutputSchema } from '../server/aiSchema.ts'
import { HTTP_STATUS, IntentFailure } from '../server/errors.ts'
import { DEFAULT_MODEL, createGemini, type Generate } from '../server/gemini.ts'
import { createHandler, type Deps } from '../server/handler.ts'
import { createLimiter } from '../server/limiter.ts'
import { localToInstant, mentionsTime } from '../server/time.ts'
import { createAuthenticate } from '../server/session.ts'
import type { OwnedWidget } from '../server/plan.ts'
import { golden } from './golden.ts'

const SECRET = 'sahte-anahtar-test'
const NOW = Date.parse(golden.now)
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const byName = (name: string) => golden.cases.find((c) => c.name === name)!
const base = byName('clarify-tarih').modelOutput
const output = (patch: Record<string, unknown>) => JSON.stringify({ ...base, ...patch })
const jsonSchema = z.fromJSONSchema(AI_JSON_SCHEMA as never)

function setup(generate: Generate | null, widgets: OwnedWidget[] = [], deps: Partial<Deps> = {}) {
  const logs: Record<string, unknown>[] = []
  const handler = createHandler({
    authenticate: async (token) => (token === 'gecerli' ? { userId: 'u1', widgets: async () => widgets } : null),
    generate, limiter: createLimiter(), now: () => NOW, log: (e) => logs.push(e), ...deps,
  })
  const call = async (body: Record<string, unknown> = {}, token: string | null = 'gecerli') => {
    const response = await handler(new Request('http://localhost/api/intent', {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ prompt: 'saat ekle', selectedId: null, timeZone: golden.timeZone, previous: null, ...body }),
    }))
    return { status: response.status, body: await response.json() as Record<string, unknown> }
  }
  return { call, logs }
}

describe('golden set', () => {
  const wildcard = (value: unknown): unknown => JSON.parse(JSON.stringify(value), (k, v) => (k === 'id' && v === '*' ? expect.stringMatching(/^[0-9a-f]{8}$/) : v))
  it.each(golden.cases.map((c) => [c.name, c] as const))('%s', async (_, c) => {
    expect(jsonSchema.safeParse(c.modelOutput).success).toBe(true)
    const generate = vi.fn<Generate>(async () => JSON.stringify(c.modelOutput))
    const { status, body } = await setup(generate, c.widgets).call({ prompt: c.prompt, selectedId: c.selectedId })
    expect(status).toBe(200)
    expect(body).toEqual(wildcard(c.expected))
    expect(proposalSchema.safeParse(body).success).toBe(true)
    expect(generate).toHaveBeenCalledTimes(1)
  })
})

describe('iki doğrulama katmanı', () => {
  it('JSON şeması yalnızca belgelenen anahtarları kullanır ve nesneleri kapatır', () => {
    const allowed = ['type', 'properties', 'required', 'additionalProperties', 'enum', 'anyOf', 'items', 'maxItems', 'minimum', 'maximum', 'description']
    const visit = (node: unknown, names = false) => {
      if (Array.isArray(node)) return node.forEach((n) => visit(n))
      if (typeof node !== 'object' || node === null) return
      if (!names && (node as { type?: unknown }).type === 'object') expect(node).toHaveProperty('additionalProperties', false)
      for (const [key, value] of Object.entries(node)) {
        if (!names) expect(allowed).toContain(key)
        visit(value, !names && key === 'properties')
      }
    }
    visit(AI_JSON_SCHEMA)
  })
  const { userMessage: _dropped, ...withoutMessage } = base
  it.each<[string, unknown]>([
    ['eksik alan', withoutMessage],
    ['bilinmeyen eylem', { ...base, action: 'RUN' }],
    ['geçersiz kart türü', { ...base, action: 'CREATE', widgetType: 'html' }],
    ['fazladan alan', { ...base, script: 'alert(1)' }],
  ])('%s: JSON şeması da Zod da reddeder', async (_, value) => {
    expect(jsonSchema.safeParse(value).success).toBe(false)
    expect(aiOutputSchema.safeParse(value).success).toBe(false)
    expect(await setup(async () => JSON.stringify(value)).call()).toEqual({ status: 502, body: { error: 'invalid_output' } })
  })
  it.each([
    ['bozuk JSON', '{"action":'],
    ['çok büyük yanıt', output({ userMessage: 'a'.repeat(50_000) })],
    ['tür ile içerik uyuşmuyor', output({ action: 'CREATE', widgetType: 'clock', widgetConfig: { title: 'a', text: '' } })],
    ['içerik yok', output({ action: 'CREATE', widgetType: 'note' })],
    ['çalıştırılabilir bağlantı', output({ action: 'CREATE', widgetType: 'link', widgetConfig: { title: 'a', url: 'javascript:alert(1)', description: '' } })],
    ['olmayan saat dilimi', output({ action: 'CREATE', widgetType: 'clock', widgetConfig: { title: 'a', timeZone: 'Mars/Base', showSeconds: false } })],
  ])('%s kart üretmez', async (_, text) => {
    expect(await setup(async () => text).call()).toEqual({ status: 502, body: { error: 'invalid_output' } })
  })
})

describe('tarih kuralları', () => {
  const countdown = (targetLocal: string) => async () => output({ action: 'CREATE', widgetType: 'countdown', widgetConfig: { title: 'Sınav', targetLocal, showProgress: false } })
  it('model tarih uydursa bile tarih söylenmemişse sorar', async () => {
    const { body } = await setup(countdown('2027-05-05T00:00')).call({ prompt: 'Sınavıma geri sayım ekle' })
    expect(body).toMatchObject({ action: 'clarify', message: expect.stringContaining('Hangi tarihe') })
  })
  it('geçmiş tarihi sorar', async () => {
    const { body } = await setup(countdown('2025-01-01T00:00')).call({ prompt: '1 Ocak 2025 için geri sayım' })
    expect(body).toMatchObject({ action: 'clarify', message: expect.stringContaining('geçmişte') })
  })
  it('sorudan sonra gelen tarihi önceki istekle birlikte değerlendirir', async () => {
    const generate = vi.fn<Generate>(countdown('2027-05-05T00:00'))
    const previous = { prompt: 'Sınavıma geri sayım ekle', proposal: { action: 'clarify', message: 'Hangi tarih?', candidateIds: [] } }
    const { body } = await setup(generate).call({ prompt: '5 Mayıs', previous })
    expect(body).toMatchObject({ action: 'create', widget: { config: { target: '2027-05-04T21:00:00.000Z' } } })
    expect(generate.mock.calls[0]![0]).toContain('Sınavıma geri sayım ekle')
  })
  it('zaman sözünü Türkçe harflerle de tanır', () => {
    for (const t of ['üç gün sonra', 'yarın', '15 ocak', 'ayın sonunda', 'ÇARŞAMBA', 'Yılbaşına']) expect([t, mentionsTime(t)]).toEqual([t, true])
    for (const t of ['final sınavıma geri sayım', 'doğum günüme say', 'yaylaya gidiş']) expect([t, mentionsTime(t)]).toEqual([t, false])
  })
  it('yerel saati yaz saatinde de doğru çevirir, olmayan günü reddeder', () => {
    expect(localToInstant('2027-01-15T09:00', 'Europe/Istanbul')).toBe('2027-01-15T06:00:00.000Z')
    expect(localToInstant('2027-07-15T09:00', 'Europe/Berlin')).toBe('2027-07-15T07:00:00.000Z')
    expect(localToInstant('2027-02-30T09:00', 'Europe/Istanbul')).toBeNull()
  })
})

describe('hedef kart', () => {
  const del = (widgetId: string) => async () => output({ action: 'DELETE', widgetType: 'note', widgetId })
  const notes = byName('clarify-coklu').widgets
  it('model seçse bile istek iki karttan birini ayırt etmiyorsa sorar', async () => {
    const { body } = await setup(del('k1'), notes).call({ prompt: 'Notu sil' })
    expect(body).toMatchObject({ action: 'clarify', candidateIds: [notes[0]!.id, notes[1]!.id] })
  })
  it('adı geçen veya seçili kart doğrudan hedeftir', async () => {
    expect((await setup(del('k2'), notes).call({ prompt: 'Alışveriş notunu sil' })).body).toMatchObject({ action: 'delete', targetId: notes[1]!.id })
    expect((await setup(del('k1'), notes).call({ prompt: 'Bunu sil', selectedId: notes[0]!.id })).body).toMatchObject({ action: 'delete', targetId: notes[0]!.id })
  })
  it('olmayan kart için silme önermez', async () => {
    expect((await setup(del('k9'), notes).call({ prompt: 'Takvimi sil' })).body).toMatchObject({ action: 'clarify' })
  })
  it('başka kullanıcının kart kimliği ne modele gider ne de öneriye girer', async () => {
    const foreign = id(999)
    const generate = vi.fn<Generate>(del(foreign))
    const previous = { prompt: 'sil', proposal: { action: 'delete', message: 'Silinecek.', targetId: foreign } }
    const { body } = await setup(generate, notes).call({ prompt: 'Bunu sil', selectedId: foreign, previous })
    expect(body.action).toBe('clarify')
    expect(JSON.stringify(body)).not.toContain(foreign)
    expect(generate.mock.calls[0]![0]).not.toContain(foreign)
  })
  it('kısaltılarak gönderilen uzun notu eksik metinle ezmez', async () => {
    const long: OwnedWidget = { id: id(7), widget: { type: 'note', config: { title: 'Uzun', text: 'a'.repeat(2000) } } }
    const update = async () => output({ action: 'UPDATE', widgetType: 'note', widgetId: 'k1', widgetConfig: { title: 'Uzun', text: 'kısa' } })
    expect((await setup(update, [long]).call({ prompt: 'Uzun nota ekle' })).body).toMatchObject({ action: 'clarify', candidateIds: [long.id] })
  })
})

describe('erişim ve sınırlar', () => {
  it('belirteç yoksa veya geçersizse modele gitmez', async () => {
    const generate = vi.fn<Generate>()
    const { call } = setup(generate)
    expect(await call({}, null)).toEqual({ status: 401, body: { error: 'auth' } })
    expect(await call({}, 'suresi-dolmus')).toEqual({ status: 401, body: { error: 'auth' } })
    expect(generate).not.toHaveBeenCalled()
  })
  it('istemcinin gönderdiği kullanıcı kimliğini ve uzun isteği reddeder', async () => {
    const generate = vi.fn<Generate>()
    const { call } = setup(generate)
    expect((await call({ user_id: id(5) })).status).toBe(400)
    expect((await call({ prompt: 'a'.repeat(601) })).status).toBe(400)
    expect((await call({ prompt: 'a'.repeat(70_000) })).status).toBe(400)
    expect(generate).not.toHaveBeenCalled()
  })
  it('kullanıcı başına sınır uygular, başkasını etkilemez', async () => {
    const limiter = createLimiter(2, 3)
    const { call } = setup(async () => output({}), [], { limiter })
    expect([(await call()).status, (await call()).status, (await call()).status]).toEqual([200, 200, 429])
    expect(limiter.take('u2', NOW)).toBe(true)
    expect(limiter.take('u1', NOW + 61_000)).toBe(true)
    expect(limiter.take('u1', NOW + 122_000)).toBe(false)
  })
  it('Supabase oturumu kullanıcının belirteciyle açılır; kimlik sunucudan gelir', async () => {
    const seen: (string | null)[][] = []
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      const token = request.headers.get('authorization')
      const { pathname } = new URL(request.url)
      seen.push([pathname, token, request.headers.get('apikey')])
      if (token !== 'Bearer iyi') return Response.json({ code: 'bad_jwt', message: 'x' }, { status: 403 })
      if (pathname.startsWith('/auth/')) return Response.json({ id: id(1), aud: 'authenticated' })
      return Response.json([{ id: id(3), ...byName('update-konum').widgets[1]!.widget }, { id: id(4), type: 'html', config: {} }])
    })
    try {
      const authenticate = createAuthenticate('https://ornek.supabase.co', 'acik-anahtar')
      expect(await authenticate('kotu')).toBeNull()
      const session = await authenticate('iyi')
      expect(session?.userId).toBe(id(1))
      expect((await session!.widgets()).map((w) => w.id)).toEqual([id(3)])
      expect(seen.slice(1)).toEqual([['/auth/v1/user', 'Bearer iyi', 'acik-anahtar'], ['/rest/v1/widgets', 'Bearer iyi', 'acik-anahtar']])
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('Supabase erişilemiyorsa oturum hatası gibi göstermez', async () => {
    const { call } = setup(async () => '', [], { authenticate: async () => { throw new IntentFailure('unavailable', 'auth_service') } })
    expect(await call()).toEqual({ status: 503, body: { error: 'unavailable' } })
  })
})

describe('Gemini hataları (gerçek SDK, sahte ağ)', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it.each([
    [401, 'authentication', 'not_configured'],
    [403, 'permission_denied', 'not_configured'],
    [404, 'model_not_found', 'not_configured'],
    [429, 'rate_limit_exceeded', 'rate_limit'],
    [429, 'quota_exceeded', 'quota'],
    [500, 'api_error', 'unavailable'],
    [503, 'service_unavailable', 'unavailable'],
  ] as const)('HTTP %i %s → %s, sızıntı yok', async (status, code, expected) => {
    const network = vi.fn(async () => Response.json({ error: { code, message: `gizli ${SECRET}` } }, { status }))
    vi.stubGlobal('fetch', network)
    const { call, logs } = setup(createGemini(SECRET, DEFAULT_MODEL))
    expect(await call()).toEqual({ status: HTTP_STATUS[expected], body: { error: expected } })
    expect(network).toHaveBeenCalledTimes(expected === 'rate_limit' || status === 503 ? 2 : 1)
    expect(logs[0]).toMatchObject({ code: expected, detail: `model_http_${status}:${code}` })
    expect(JSON.stringify(logs)).not.toContain(SECRET)
  })
  // Geçersiz anahtarla gerçek servisten alınan biçim (20 Aralık 2026); günlük kota ayrıntısı Google'ın QuotaFailure biçimidir.
  it.each([
    [400, { status: 'INVALID_ARGUMENT', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] }, 'not_configured', 'api_key_invalid'],
    [429, { status: 'RESOURCE_EXHAUSTED', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] }, 'quota', 'resource_exhausted'],
    [429, { status: 'RESOURCE_EXHAUSTED', details: [{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }] }, 'rate_limit', 'resource_exhausted'],
  ] as const)('Google altyapı biçimi: HTTP %i', async (status, error, expected, reason) => {
    vi.stubGlobal('fetch', async () => Response.json([{ error: { code: status, message: SECRET, ...error } }], { status }))
    const { call, logs } = setup(createGemini(SECRET, DEFAULT_MODEL))
    expect((await call()).body).toEqual({ error: expected })
    expect(logs[0]).toMatchObject({ detail: `model_http_${status}:${reason}` })
    expect(JSON.stringify(logs)).not.toContain(SECRET)
  })
  it.each<[string, () => Promise<Response>]>([
    ['503', async () => Response.json({ error: { code: 'service_unavailable' } }, { status: 503 })],
    ['429', async () => Response.json({ error: { code: 'rate_limit_exceeded' } }, { status: 429 })],
    ['kopan ağ', async () => { throw new TypeError('fetch failed') }],
  ])('geçici hata (%s) sonrası tek yeniden denemeyle yanıt alır', async (_, fail) => {
    const network = vi.fn(async () => Response.json({ id: 'x', status: 'completed', model: DEFAULT_MODEL, steps: [{ type: 'model_output', content: [{ type: 'text', text: output({}) }] }] }))
    network.mockImplementationOnce(fail)
    vi.stubGlobal('fetch', network)
    expect((await setup(createGemini(SECRET, DEFAULT_MODEL)).call()).status).toBe(200)
    expect(network).toHaveBeenCalledTimes(2)
  })
  it('zaman aşımı ve kopan ağ ayrılır', async () => {
    // Ağ iptal işaretini hiç dinlemese bile süre sınırı çalışmalı: Node bu işareti bellekten silebiliyor.
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    expect(await setup(createGemini(SECRET, DEFAULT_MODEL, 300)).call()).toEqual({ status: 504, body: { error: 'timeout' } })
    const broken = vi.fn(async () => { throw new TypeError('fetch failed') })
    vi.stubGlobal('fetch', broken)
    expect(await setup(createGemini(SECRET, DEFAULT_MODEL)).call()).toEqual({ status: 503, body: { error: 'unavailable' } })
    expect(broken).toHaveBeenCalledTimes(2)
  })
  it('modelin bozuk JSON üretmesi API hatasından ayrılır ve yeniden denenmez', async () => {
    const network = vi.fn(async () => Response.json({ id: 'x', status: 'completed', model: DEFAULT_MODEL, steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"action":' }] }] }))
    vi.stubGlobal('fetch', network)
    const { call, logs } = setup(createGemini(SECRET, DEFAULT_MODEL))
    expect(await call()).toEqual({ status: 502, body: { error: 'invalid_output' } })
    expect(logs[0]).toMatchObject({ code: 'invalid_output', detail: 'broken_json' })
    expect(network).toHaveBeenCalledTimes(1)
  })
  it('doğru modeli, şemayı ve saklamama isteğini gönderir', async () => {
    let sent: unknown
    let url = ''
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      url = request.url
      sent = await request.json()
      return Response.json({ id: 'x', status: 'completed', model: DEFAULT_MODEL, steps: [{ type: 'model_output', content: [{ type: 'text', text: output({}) }] }] })
    })
    expect((await setup(createGemini(SECRET, DEFAULT_MODEL)).call()).body).toMatchObject({ action: 'clarify' })
    expect(url).not.toContain(SECRET)
    expect(sent).toMatchObject({ model: 'gemini-3.5-flash-lite', store: false, response_format: { type: 'text', mime_type: 'application/json', schema: AI_JSON_SCHEMA } })
  })
  it('anahtar yoksa anlaşılır hata döner', async () => {
    const { call, logs } = setup(null)
    expect(await call()).toEqual({ status: 503, body: { error: 'not_configured' } })
    expect(logs[0]).toMatchObject({ detail: 'gemini_key_missing' })
  })
  it('her hata kodunun Türkçe mesajı ve durum kodu var', () => {
    for (const code of errorCodes) {
      expect(ERROR_TEXT[code]).toBeTruthy()
      expect(HTTP_STATUS[code]).toBeGreaterThanOrEqual(400)
    }
  })
})
