/**
 * GERÇEK Gemini çağrısı yapar ve ücretsiz kotadan harcar. Supabase'e dokunmaz.
 *   npm run smoke:gemini             3 örnek
 *   npm run smoke:gemini -- --all    golden.json'daki bütün örnekler
 *   npm run smoke:gemini -- --only=note   tek örnek
 * Anahtar hiçbir zaman yazdırılmaz.
 */
import { proposalSchema } from '../shared/intent.ts'
import { IntentFailure } from '../server/errors.ts'
import { DEFAULT_MODEL, createGemini } from '../server/gemini.ts'
import { parseOutput, toProposal } from '../server/plan.ts'
import { buildInput, shortenedIds } from '../server/prompt.ts'
import { golden } from '../tests/golden.ts'

const key = process.env.GEMINI_API_KEY
if (!key) {
  console.error('GEMINI_API_KEY boş. .env.local dosyasına ekleyip yeniden çalıştır.')
  process.exit(1)
}
const all = process.argv.includes('--all')
const model = process.env.GEMINI_MODEL || DEFAULT_MODEL
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
const cases = only ? golden.cases.filter((c) => c.name === only) : all ? golden.cases : golden.cases.filter((c) => ['countdown', 'update', 'clarify-tarih'].includes(c.name))

/** Beklenen her alan yanıtta aynı değerle var mı? Beklenmeyen alanlara bakmaz. */
const includes = (actual: unknown, wanted: unknown): boolean => {
  if (Array.isArray(wanted)) return JSON.stringify(actual) === JSON.stringify(wanted)
  if (typeof wanted !== 'object' || wanted === null) return actual === wanted
  return Object.entries(wanted).every(([k, v]) => includes((actual as Record<string, unknown> | null)?.[k], v))
}

// Her ağ isteğinin durum kodu yazılır: yeniden denemeler gizli kalmasın.
let statuses: number[] = []
const network = globalThis.fetch
globalThis.fetch = async (...args) => {
  const response = await network(...args)
  statuses.push(response.status)
  return response
}

/** Onaydan önce iş bitmiş gibi konuşmamalı. */
const CLAIMS_DONE = /(ekledim|sildim|kaldırdım|değiştirdim|güncelledim|taşıdım|büyüttüm|kaydettim|oluşturdum|yaptım)(?!\p{L})/iu

console.log(`İstenen model: ${model} · ${cases.length} çağrı`)
let passed = 0
const failures = { api: 0, json: 0, content: 0 }
for (const [i, c] of cases.entries()) {
  // Ücretsiz katmanın dakikalık sınırına takılmamak için aralıklı gider.
  if (i) await new Promise((r) => setTimeout(r, all ? 3000 : 1000))
  const started = Date.now()
  let answered = ''
  statuses = []
  try {
    const context = {
      request: { prompt: c.prompt, selectedId: c.selectedId, timeZone: golden.timeZone, previous: null },
      widgets: c.widgets, timeZone: golden.timeZone, now: Date.parse(golden.now), shortened: shortenedIds(c.widgets, c.selectedId),
    }
    const generate = createGemini(key, model, undefined, (m) => { answered = m.replace(/^models\//, '') })
    const proposal = proposalSchema.parse(toProposal(parseOutput(await generate(buildInput(context), new AbortController().signal)), context))
    const ok = includes(proposal, c.live) && answered === model && !CLAIMS_DONE.test(proposal.message)
    if (ok) passed++
    else failures.content++
    console.log(`${ok ? 'GEÇTİ' : 'KALDI (beklenen içerik değil)'}  ${c.name}  ${Date.now() - started} ms  yanıtlayan=${answered || 'bildirilmedi'}  HTTP ${statuses.join('→')}\n       ${JSON.stringify(proposal)}`)
  } catch (error) {
    const badOutput = error instanceof IntentFailure && error.code === 'invalid_output'
    failures[badOutput ? 'json' : 'api']++
    console.log(`KALDI (${badOutput ? 'modelin JSON çıktısı geçersiz' : 'API hatası'})  ${c.name}  ${Date.now() - started} ms  ${error instanceof IntentFailure ? `${error.code} (${error.detail})` : 'beklenmeyen hata'}  HTTP ${statuses.join('→') || 'yok'}`)
    if (error instanceof IntentFailure && ['not_configured', 'quota'].includes(error.code)) break
  }
}
if (!cases.length) console.log('Bu adda örnek yok.')
const failed = failures.api + failures.json + failures.content
console.log(`SONUÇ: ${passed}/${cases.length} geçti · API hatası ${failures.api} · geçersiz JSON ${failures.json} · yanlış içerik ${failures.content}`)
process.exitCode = cases.length && passed === cases.length && !failed ? 0 : 1
