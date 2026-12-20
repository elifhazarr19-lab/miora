/** Modelin doldurduğu formu, onaya sunulacak güvenli öneriye çevirir. Veritabanına dokunmaz. */
import { randomUUID } from 'node:crypto'
import { proposalSchema, type IntentRequest, type Proposal } from '../shared/intent.ts'
import { WIDGET_NAMES, widgetSchema, type Widget } from '../shared/widgets.ts'
import { aiConfigs, aiOutputSchema, type AiOutput } from './aiSchema.ts'
import { IntentFailure } from './errors.ts'
import { localToInstant, mentionsTime } from './time.ts'

export interface OwnedWidget { id: string; widget: Widget }
export interface PlanContext { request: IntentRequest; widgets: OwnedWidget[]; timeZone: string; now: number; shortened: ReadonlySet<string> }

export const aliasOf = (index: number) => `k${index + 1}`
const invalid = (detail: string) => new IntentFailure('invalid_output', detail)
const clarify = (message: string, candidateIds: string[] = []): Proposal => ({ action: 'clarify', message, candidateIds: candidateIds.slice(0, 6) })
const clip = (text: string) => { const t = text.trim(); return t.length > 400 ? `${t.slice(0, 399)}…` : t }
const low = (s: string) => s.toLocaleLowerCase('tr-TR')

const MAX_OUTPUT = 40_000

export function parseOutput(text: string): AiOutput {
  if (text.length > MAX_OUTPUT) throw invalid('output_too_large')
  let json: unknown
  try { json = JSON.parse(text) } catch { throw invalid('broken_json') }
  const result = aiOutputSchema.safeParse(json)
  if (!result.success) throw invalid(`schema:${result.error.issues[0]?.path.join('.') || 'root'}`)
  return result.data
}

/** Türe özel alanları doğrular ve kimlik, başlangıç anı gibi teknik alanları kod olarak ekler. */
function buildWidget(out: AiOutput, existing: Widget | null, ctx: PlanContext): Widget | { ask: string } {
  const type = out.widgetType
  if (!type || (existing && existing.type !== type)) throw invalid('widget_type')
  const parsed = aiConfigs[type].safeParse(out.widgetConfig)
  if (!parsed.success) throw invalid(`config:${type}`)
  let config: Record<string, unknown> = parsed.data

  if (type === 'note') {
    const { title, text } = aiConfigs.note.parse(config)
    config = { title, text: text ?? (existing?.type === 'note' ? existing.config.text : '') }
  } else if (type === 'todo') {
    const { title, tasks } = aiConfigs.todo.parse(config)
    const known = new Set(existing?.type === 'todo' ? existing.config.items.map((i) => i.id) : [])
    config = { title, items: tasks.map((t) => ({ text: t.text, done: t.done, id: t.id && known.delete(t.id) ? t.id : randomUUID().slice(0, 8) })) }
  } else if (type === 'countdown') {
    const { title, targetLocal, showProgress } = aiConfigs.countdown.parse(config)
    const old = existing?.type === 'countdown' ? existing.config : null
    let target = localToInstant(targetLocal, ctx.timeZone)
    if (!target) throw invalid('date')
    // Model dakikaya kadar görür; tarih aynıysa kayıttaki saniyeyi koru.
    if (old && Math.abs(Date.parse(old.target) - Date.parse(target)) < 60_000) target = old.target
    const changed = target !== old?.target
    const { previous, prompt } = ctx.request
    const drafted = previous?.proposal.action === 'create' && previous.proposal.widget.type === 'countdown'
    if (changed && !drafted && !mentionsTime(`${previous?.prompt ?? ''} ${prompt}`)) return { ask: 'Hangi tarihe geri sayayım? Gün ve ay yeterli, istersen saat de ekleyebilirsin.' }
    if (changed && Date.parse(target) <= ctx.now) return { ask: 'Bu tarih geçmişte kalıyor. Hangi ileri tarihe geri sayayım?' }
    config = { title, target, showProgress, startedAt: old?.startedAt ?? new Date(ctx.now).toISOString() }
  } else if (type === 'link') {
    const { url } = aiConfigs.link.parse(config)
    config = { ...config, url: /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(url.trim()) ? `https://${url.trim()}` : url.trim() }
  }
  const widget = widgetSchema.safeParse({ type, config })
  if (!widget.success) throw invalid(`widget:${type}.${widget.error.issues[0]?.path.slice(1).join('.') ?? ''}`)
  return widget.data
}

/** Aynı türden birden fazla kart varken, yazılan istek hedefi ayırt etmiyorsa tahmin etme. */
function rivalsOf(target: OwnedWidget, ctx: PlanContext): OwnedWidget[] {
  const same = ctx.widgets.filter((w) => w.widget.type === target.widget.type)
  if (same.length < 2) return []
  const { selectedId, previous, prompt } = ctx.request
  if (selectedId === target.id) return []
  if (previous && 'targetId' in previous.proposal && previous.proposal.targetId === target.id) return []
  const words = (w: OwnedWidget) => low(w.widget.config.title).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1)
  const others = new Set(same.filter((w) => w !== target).flatMap(words))
  const said = low(`${previous?.prompt ?? ''} ${prompt}`).split(/[^\p{L}\p{N}]+/u)
  const distinct = words(target).filter((x) => !others.has(x))
  // Türkçe ekler için kelime başı yeterli: "matematik" → "matematiğin".
  const named = distinct.some((x) => said.some((s) => s.startsWith(x.length > 4 ? x.slice(0, -1) : x)))
  return named ? [] : same
}

export function toProposal(out: AiOutput, ctx: PlanContext): Proposal {
  const message = clip(out.userMessage) || 'Önizlemeyi hazırladım.'
  const byAlias = (alias: string | null) => ctx.widgets.find((_, i) => aliasOf(i) === alias)
  const draft = (): Proposal => {
    if (out.action === 'UNSUPPORTED') return { action: 'unsupported', message }
    if (out.action === 'ASK_CLARIFICATION') {
      return clarify(clip(out.clarificationQuestion ?? '') || message, out.candidateIds.flatMap((a) => byAlias(a)?.id ?? []))
    }
    if (out.action === 'CREATE') {
      const widget = buildWidget(out, null, ctx)
      return 'ask' in widget ? clarify(widget.ask) : { action: 'create', message, widget, layout: out.layout }
    }
    const target = byAlias(out.widgetId)
    if (!target) return clarify('Bahsettiğin kartı tuvalinde bulamadım. Hangi kartı kastediyorsun?', ctx.widgets.map((w) => w.id))
    const rivals = rivalsOf(target, ctx)
    if (rivals.length) return clarify(`Birden fazla “${WIDGET_NAMES[target.widget.type]}” kartın var. Hangisini kastediyorsun?`, rivals.map((w) => w.id))
    if (out.action === 'DELETE') return { action: 'delete', message, targetId: target.id }

    // Yalnızca yer veya boyut değişiyorsa içerik modelden değil kayıttan gelir.
    let widget = target.widget
    if (out.widgetConfig !== null) {
      const text = (out.widgetConfig as { text?: unknown }).text
      if (ctx.shortened.has(target.id) && typeof text === 'string') return clarify('Bu not uzun olduğu için tamamını okumadım. Kartı seçip isteğini yeniden yazar mısın?', [target.id])
      const built = buildWidget(out, target.widget, ctx)
      if ('ask' in built) return clarify(built.ask)
      widget = built
    }
    const layout = out.layout?.corner || out.layout?.resize ? out.layout : null
    if (!layout && JSON.stringify(widget) === JSON.stringify(target.widget)) return clarify('Bu kartta neyin değişmesini istediğini anlayamadım. Biraz daha açar mısın?')
    return { action: 'update', message, targetId: target.id, widget, layout }
  }
  const proposal = proposalSchema.safeParse(draft())
  if (!proposal.success) throw invalid('proposal')
  return proposal.data
}
