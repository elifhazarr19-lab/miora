import { GoogleGenAI } from '@google/genai'
import { AI_JSON_SCHEMA } from './aiSchema.ts'
import { IntentFailure } from './errors.ts'
import { SYSTEM_INSTRUCTION } from './prompt.ts'

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
export const MODEL_TIMEOUT = 20_000

/** Tek bir model çağrısı: JSON metni döndürür. Testler bunun yerine sabit yanıt veren bir işlev koyar. */
export type Generate = (input: string, signal: AbortSignal) => Promise<string>

/**
 * Yanıt gövdesinden yalnızca kısa hata kodunu alır. İki biçim vardır: belgedeki {error:{code:"quota_exceeded"}}
 * ve Google altyapısının [{error:{status, details:[{reason}]}}] biçimi (geçersiz anahtar böyle döner).
 */
function reasonOf(body: unknown): string {
  if (typeof body !== 'string') return ''
  let json: unknown
  try { json = JSON.parse(body) } catch { return '' }
  type Info = { code?: unknown; status?: unknown; details?: { reason?: unknown }[] }
  const error = ((Array.isArray(json) ? json[0] : json) as { error?: Info } | null)?.error
  const details = Array.isArray(error?.details) ? error.details : []
  const found = [details.find((d) => typeof d?.reason === 'string')?.reason, error?.status, error?.code].find((v) => typeof v === 'string')
  return String(found ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 40)
}

/** SDK ve ağ hatalarını sözleşmedeki kodlara çevirir. Google'ın hata metni günlüğe bile yazılmaz. */
export function toFailure(error: unknown, timedOut: boolean): IntentFailure {
  if (timedOut) return new IntentFailure('timeout', 'model_timeout')
  if (error instanceof IntentFailure) return error
  const { status, body } = (error ?? {}) as { status?: unknown; body?: unknown }
  const reason = reasonOf(body)
  const detail = `model_http_${typeof status === 'number' ? status : 'none'}${reason && `:${reason}`}`
  if (status === 401 || status === 402 || status === 403 || status === 404) return new IntentFailure('not_configured', detail)
  if (status === 429) return new IntentFailure(reason === 'quota_exceeded' || /PerDay/i.test(String(body)) ? 'quota' : 'rate_limit', detail)
  // 400: geçersiz anahtar veya bizim kurduğumuz istek hatalı. İkisi de kullanıcının düzeltebileceği bir şey değil.
  if (status === 400) return new IntentFailure('not_configured', detail)
  return new IntentFailure('unavailable', detail)
}

/** Yalnızca geçici hatalar: 503, kopan ağ ve dakikalık sınır. Günlük kota, yanlış anahtar ve hatalı JSON tekrarla düzelmez. */
function retryDelay(error: unknown): number | null {
  if (error instanceof IntentFailure) return null
  const { status } = (error ?? {}) as { status?: unknown }
  if (status === 429) return toFailure(error, false).code === 'rate_limit' ? 2000 : null
  return status === 503 || typeof status !== 'number' ? 700 : null
}

export function createGemini(apiKey: string, model: string, timeoutMs = MODEL_TIMEOUT, onModel?: (model: string) => void): Generate {
  const client = new GoogleGenAI({ apiKey })
  return async (input, signal) => {
    // AbortSignal.any ve AbortSignal.timeout bilerek kullanılmaz: Node bunları istek sürerken bellekten
    // silebiliyor ve süre sınırı hiç çalışmıyor. Zamanlayıcı ve yarış, sınırı her durumda uygular.
    const limit = new AbortController()
    let timedOut = false
    let stop = () => {}
    const stopped = new Promise<never>((_, reject) => {
      stop = () => { limit.abort(); reject(new IntentFailure('unavailable', 'client_gone')) }
    })
    const timer = setTimeout(() => { timedOut = true; stop() }, timeoutMs)
    signal.addEventListener('abort', stop, { once: true })
    if (signal.aborted) stop()
    try {
      const send = () => client.interactions.create(
        {
          model,
          input,
          system_instruction: SYSTEM_INSTRUCTION,
          response_format: { type: 'text', mime_type: 'application/json', schema: AI_JSON_SCHEMA },
          generation_config: { thinking_level: 'low', max_output_tokens: 8192 },
          store: false, // Varsayılanı açıktır: istek Google tarafında sonradan okunmak üzere saklanmasın.
          automatic_continuation: false,
        },
        // SDK'nın kendi yeniden denemeleri kapalı: kota hataları tekrarlanıp kotayı daha da harcamasın.
        { maxRetries: 0, signal: limit.signal },
      )
      // En fazla bir yeniden deneme, aynı süre sınırı içinde.
      const answer = send().catch(async (error: unknown) => {
        const delay = limit.signal.aborted ? null : retryDelay(error)
        if (delay === null) throw error
        await new Promise((r) => setTimeout(r, delay))
        if (limit.signal.aborted) throw error
        return send()
      })
      const result = await Promise.race([answer, stopped])
      onModel?.(String(result.model ?? ''))
      if (result.status !== 'completed') throw new IntentFailure('invalid_output', `model_status_${result.status}`)
      if (!result.output_text) throw new IntentFailure('invalid_output', 'empty_output')
      return result.output_text
    } catch (error) {
      throw toFailure(error, timedOut)
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
    }
  }
}
