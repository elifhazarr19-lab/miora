/** POST /api/intent: kimlik → sınır → kartlar (RLS) → tek model çağrısı → doğrulama → öneri. Kayıt yapmaz. */
import { intentRequestSchema } from '../shared/intent.ts'
import { isTimeZone } from '../shared/widgets.ts'
import { HTTP_STATUS, IntentFailure } from './errors.ts'
import { toFailure, type Generate } from './gemini.ts'
import type { Limiter } from './limiter.ts'
import { parseOutput, toProposal, type PlanContext } from './plan.ts'
import { buildInput, shortenedIds } from './prompt.ts'
import type { Authenticate } from './session.ts'

export interface Deps {
  authenticate: Authenticate | null
  generate: Generate | null
  limiter: Limiter
  now?: () => number
  log?: (entry: Record<string, unknown>) => void
}

const MAX_BODY = 64_000
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

async function readRequest(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new IntentFailure('bad_request', 'body_too_large')
  const text = await request.text()
  if (text.length > MAX_BODY) throw new IntentFailure('bad_request', 'body_too_large')
  let json: unknown
  try { json = JSON.parse(text) } catch { throw new IntentFailure('bad_request', 'body_json') }
  const parsed = intentRequestSchema.safeParse(json)
  if (!parsed.success) throw new IntentFailure('bad_request', `body:${parsed.error.issues[0]?.path.join('.') ?? ''}`)
  return parsed.data
}

export function createHandler({ authenticate, generate, limiter, now = Date.now, log = (e) => console.error(JSON.stringify(e)) }: Deps) {
  return async (request: Request): Promise<Response> => {
    const started = now()
    try {
      if (!authenticate) throw new IntentFailure('not_configured', 'supabase_env_missing')
      const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
      if (!token) throw new IntentFailure('auth', 'no_token')
      const session = await authenticate(token)
      if (!session) throw new IntentFailure('auth', 'token_rejected')
      const body = await readRequest(request)
      if (!generate) throw new IntentFailure('not_configured', 'gemini_key_missing')
      if (!limiter.take(session.userId, started)) throw new IntentFailure('rate_limit', 'user_limit')

      const widgets = await session.widgets()
      const context: PlanContext = {
        request: body, widgets, now: started,
        timeZone: isTimeZone(body.timeZone) ? body.timeZone : 'Europe/Istanbul',
        shortened: shortenedIds(widgets, body.selectedId),
      }
      const text = await generate(buildInput(context), request.signal).catch((error: unknown) => { throw toFailure(error, false) })
      return reply(toProposal(parseOutput(text), context))
    } catch (error) {
      const failure = error instanceof IntentFailure ? error : new IntentFailure('unavailable', 'unexpected')
      // İstek metni, kart içeriği, belirteç veya anahtar asla yazılmaz.
      log({ at: 'intent', code: failure.code, detail: failure.detail, ms: now() - started })
      return reply({ error: failure.code }, HTTP_STATUS[failure.code])
    }
  }
}
