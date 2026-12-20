import { errorCodes, proposalSchema, type IntentErrorCode } from '../../shared/intent.ts'
import type { IntentClient } from './types.ts'

export const ERROR_TEXT: Record<IntentErrorCode | 'offline', string> = {
  auth: 'Oturumun sona ermiş. Çıkıp yeniden giriş yapar mısın?',
  bad_request: 'Bu isteği okuyamadım. Daha kısa ve sade yazmayı dener misin?',
  rate_limit: 'Çok hızlı gidiyoruz. Bir dakika sonra yeniden dene.',
  quota: 'Yapay zekânın bugünkü kullanım sınırı doldu. Kartların yerinde, yalnızca yeni istekler bekleyecek.',
  timeout: 'Yanıt beklenenden uzun sürdü, isteği durdurdum. Yeniden dener misin?',
  invalid_output: 'Yapay zekâ geçerli bir kart üretemedi, bu yüzden hiçbir şey eklemedim. İsteğini biraz daha açık yazabilirsin.',
  not_configured: 'Yapay zekâ bağlantısının ayarında bir sorun var. Kartların yerinde; istekler ayar düzelince çalışacak.',
  unavailable: 'Yapay zekâ servisine şu an ulaşılamıyor. Biraz sonra yeniden dene.',
  offline: 'İnternet bağlantısı yok gibi görünüyor. Bağlantını kontrol et.',
}

export class IntentError extends Error {
  constructor(readonly code: IntentErrorCode | 'offline') {
    super(ERROR_TEXT[code])
  }
}

const CLIENT_TIMEOUT = 30_000

export function createIntentClient(getToken: () => Promise<string | null>, fetcher: typeof fetch = fetch): IntentClient {
  return async (request, signal) => {
    const token = await getToken()
    if (!token) throw new IntentError('auth')
    const timeout = AbortSignal.timeout(CLIENT_TIMEOUT)
    let response: Response
    let body: unknown
    try {
      response = await fetcher('/api/intent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(request),
        signal: AbortSignal.any([signal, timeout]),
      })
      body = await response.json().catch(() => null)
    } catch (error) {
      if (signal.aborted) throw error
      if (timeout.aborted) throw new IntentError('timeout')
      throw new IntentError(navigator.onLine === false ? 'offline' : 'unavailable')
    }
    if (!response.ok) {
      const code = (body as { error?: unknown } | null)?.error
      throw new IntentError(errorCodes.find((c) => c === code) ?? 'unavailable')
    }
    const proposal = proposalSchema.safeParse(body)
    if (!proposal.success) throw new IntentError('invalid_output')
    return proposal.data
  }
}
