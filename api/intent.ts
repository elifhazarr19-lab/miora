/** Vercel Function. Yerelde aynı dosyayı server/devApi.ts çalıştırır; sözleşme tektir. */
import { DEFAULT_MODEL, createGemini } from '../server/gemini.ts'
import { createHandler } from '../server/handler.ts'
import { createLimiter } from '../server/limiter.ts'
import { createAuthenticate } from '../server/session.ts'

const limiter = createLimiter()

export function POST(request: Request): Promise<Response> {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, GEMINI_API_KEY: secret, GEMINI_MODEL: model } = process.env
  return createHandler({
    authenticate: url && key ? createAuthenticate(url, key) : null,
    generate: secret ? createGemini(secret, model || DEFAULT_MODEL) : null,
    limiter,
  })(request)
}
