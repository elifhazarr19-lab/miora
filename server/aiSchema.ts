/**
 * Modelin doldurduğu form. Aynı Zod tanımından iki katman çıkar:
 * 1) AI_JSON_SCHEMA Gemini'ye gönderilir ve üretimi sınırlar,
 * 2) aiOutputSchema gelen metni yeniden doğrular. Biri diğerinin yerine geçmez.
 */
import { z } from 'zod'
import { WIDGET_NAMES, type Widget, type WidgetType } from '../shared/widgets.ts'
import { layoutChangeSchema } from '../shared/intent.ts'
import { instantToLocal } from './time.ts'

const title = z.string().min(1).max(80)

export const aiConfigs = {
  note: z.strictObject({ title, text: z.string().max(4000).nullable().describe('Notun tamamı. Güncellemede metin değişmiyorsa null.') }),
  todo: z.strictObject({
    title,
    tasks: z.array(z.strictObject({ id: z.string().max(40).nullable().describe('Var olan görevin kimliği; yeni görevde null.'), text: z.string().min(1).max(200), done: z.boolean() })).max(50),
  }),
  countdown: z.strictObject({ title, targetLocal: z.string().describe('Kullanıcının yerel saati, YYYY-MM-DDTHH:mm'), showProgress: z.boolean() }),
  pomodoro: z.strictObject({ title, focusMinutes: z.int().min(1).max(180), breakMinutes: z.int().min(1).max(60) }),
  clock: z.strictObject({ title, timeZone: z.string().max(60).describe('IANA adı, örneğin Europe/Istanbul'), showSeconds: z.boolean() }),
  link: z.strictObject({ title, url: z.string().max(2000).describe('http veya https adresi'), description: z.string().max(200) }),
  progress: z.strictObject({ title, current: z.number().min(0), target: z.number().min(0), unit: z.string().max(20) }),
} satisfies Record<WidgetType, z.ZodType>
export type AiConfig<T extends WidgetType> = z.infer<(typeof aiConfigs)[T]>

const types = Object.keys(WIDGET_NAMES) as [WidgetType, ...WidgetType[]]

export const aiOutputSchema = z.strictObject({
  action: z.enum(['CREATE', 'UPDATE', 'DELETE', 'ASK_CLARIFICATION', 'UNSUPPORTED']),
  userMessage: z.string().describe('Kullanıcıya bir iki cümlelik doğal Türkçe açıklama.'),
  widgetType: z.enum(types).nullable(),
  widgetId: z.string().max(40).nullable().describe('UPDATE ve DELETE için listedeki kısa kimlik, örneğin k2.'),
  widgetConfig: z.union([...Object.values(aiConfigs), z.null()]),
  layout: z.union([layoutChangeSchema, z.null()]).describe('Yalnızca yer veya boyut istendiyse.'),
  clarificationQuestion: z.string().nullable(),
  candidateIds: z.array(z.string().max(40)).max(6).describe('Birden fazla kart uyuyorsa onların kısa kimlikleri, yoksa boş.'),
})
export type AiOutput = z.infer<typeof aiOutputSchema>

/** Gemini'nin yok saydığı veya belgelemediği anahtarlar gönderilmez; bu sınırları Zod uygular. */
const DROP = new Set(['$schema', 'minLength', 'maxLength', 'pattern', 'default'])
function prune(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(prune)
  if (typeof node !== 'object' || node === null) return node
  return Object.fromEntries(Object.entries(node).filter(([k]) => !DROP.has(k)).map(([k, v]) => [k, prune(v)]))
}
export const AI_JSON_SCHEMA = prune(z.toJSONSchema(aiOutputSchema)) as Record<string, unknown>

/** Kayıtlı kartı modelin formuna çevirir: teknik alanlar (başlangıç anı, UTC) modele gösterilmez. */
export function toAiConfig(widget: Widget, timeZone: string): Record<string, unknown> {
  if (widget.type === 'todo') return { title: widget.config.title, tasks: widget.config.items }
  if (widget.type === 'countdown') {
    const { title, target, showProgress } = widget.config
    return { title, targetLocal: instantToLocal(target, timeZone), showProgress }
  }
  return widget.config
}
