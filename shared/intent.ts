/** AI uç noktasının istek ve yanıt sözleşmesi. */
import { z } from 'zod'
import { widgetSchema } from './widgets.ts'

export const MAX_PROMPT = 600

export const layoutChangeSchema = z.strictObject({
  corner: z
    .enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top', 'bottom', 'left', 'right', 'center'])
    .nullable(),
  resize: z.enum(['larger', 'smaller', 'wider', 'narrower', 'taller', 'shorter']).nullable(),
})
export type LayoutChange = z.infer<typeof layoutChangeSchema>

const message = z.string().trim().min(1).max(400)

export const proposalSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), message, widget: widgetSchema, layout: layoutChangeSchema.nullable() }),
  z.strictObject({
    action: z.literal('update'),
    message,
    targetId: z.uuid(),
    widget: widgetSchema,
    layout: layoutChangeSchema.nullable(),
  }),
  z.strictObject({ action: z.literal('delete'), message, targetId: z.uuid() }),
  z.strictObject({ action: z.literal('clarify'), message, candidateIds: z.array(z.uuid()).max(6) }),
  z.strictObject({ action: z.literal('unsupported'), message }),
])
export type Proposal = z.infer<typeof proposalSchema>

export const intentRequestSchema = z.strictObject({
  prompt: z.string().trim().min(1).max(MAX_PROMPT),
  selectedId: z.uuid().nullable(),
  timeZone: z.string().max(60),
  /** Onay bekleyen taslak veya açıklama sorusu varsa konuşmanın önceki adımı. */
  previous: z.strictObject({ prompt: z.string().max(MAX_PROMPT), proposal: proposalSchema }).nullable(),
})
export type IntentRequest = z.infer<typeof intentRequestSchema>

export const errorCodes = ['auth', 'bad_request', 'rate_limit', 'quota', 'timeout', 'invalid_output', 'not_configured', 'unavailable'] as const
export type IntentErrorCode = (typeof errorCodes)[number]
