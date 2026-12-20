import { IntentError, createIntentClient } from '../src/lib/intentClient.ts'
import { readAnswer } from '../src/command/useCommand.ts'

const request = { prompt: 'x', selectedId: null, previous: null, timeZone: 'Europe/Istanbul' }
const call = (response: () => Promise<Response>, token: string | null = 't') =>
  createIntentClient(async () => token, response as typeof fetch)(request, new AbortController().signal)
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e instanceof IntentError ? e.code : 'other'))

describe('AI istemcisi', () => {
  it('geçerli öneriyi geçirir', async () => {
    await expect(call(async () => Response.json({ action: 'unsupported', message: 'Olmaz' }))).resolves.toMatchObject({ action: 'unsupported' })
  })
  it('bozuk JSON, şema dışı yanıt ve sunucu hatalarını ayırır', async () => {
    expect(await code(call(async () => new Response('<html>')))).toBe('invalid_output')
    expect(await code(call(async () => Response.json({ action: 'create', widget: { type: 'html' } })))).toBe('invalid_output')
    expect(await code(call(async () => Response.json({ error: 'quota' }, { status: 429 })))).toBe('quota')
    expect(await code(call(async () => new Response('x', { status: 502 })))).toBe('unavailable')
    expect(await code(call(async () => { throw new TypeError('ağ') }))).toBe('unavailable')
    expect(await code(call(async () => Response.json({}), null))).toBe('auth')
  })
})

it('yazılı evet ve hayırı anlar, gerisini yeni istek sayar', () => {
  expect([readAnswer('Evet!'), readAnswer('HAYIR'), readAnswer('evet ama başlığı değiştir')]).toEqual(['yes', 'no', null])
})
