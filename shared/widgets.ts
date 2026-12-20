/**
 * Widget sözleşmesi. Hem tarayıcı hem sunucu bu dosyayı kullanır;
 * AI çıktısı dahil hiçbir veri buradan geçmeden ekrana veya kayda ulaşmaz.
 */
import { z } from 'zod'

export const SCHEMA_VERSION = 1

const title = z.string().trim().min(1).max(80)

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('tr-TR', { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** Yalnızca http(s): javascript:, data: gibi adresler çalıştırılabilir olduğu için reddedilir. */
export function isSafeUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
  } catch {
    return false
  }
}

const instant = z.iso.datetime({ offset: true })

export const noteConfig = z.strictObject({ title, text: z.string().max(4000) })

export const todoItem = z.strictObject({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1).max(200),
  done: z.boolean(),
})
export const todoConfig = z.strictObject({
  title,
  items: z
    .array(todoItem)
    .max(50)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, 'Görev kimlikleri benzersiz olmalı'),
})

export const countdownConfig = z
  .strictObject({ title, target: instant, startedAt: instant, showProgress: z.boolean() })
  .refine((c) => Date.parse(c.startedAt) < Date.parse(c.target), 'Hedef tarih başlangıçtan sonra olmalı')

export const pomodoroConfig = z.strictObject({
  title,
  focusMinutes: z.number().int().min(1).max(180),
  breakMinutes: z.number().int().min(1).max(60),
})

export const clockConfig = z.strictObject({
  title,
  timeZone: z.string().max(60).refine(isTimeZone, 'Geçersiz saat dilimi'),
  showSeconds: z.boolean(),
})

export const linkConfig = z.strictObject({
  title,
  url: z.string().max(2000).refine(isSafeUrl, 'Yalnızca http ve https adresleri'),
  description: z.string().max(200),
})

export const progressConfig = z
  .strictObject({
    title,
    current: z.number().min(0).max(1_000_000),
    target: z.number().positive().max(1_000_000),
    unit: z.string().trim().max(20),
  })
  .refine((c) => c.current <= c.target, 'Mevcut değer hedefi aşamaz')

export const widgetSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('note'), config: noteConfig }),
  z.strictObject({ type: z.literal('todo'), config: todoConfig }),
  z.strictObject({ type: z.literal('countdown'), config: countdownConfig }),
  z.strictObject({ type: z.literal('pomodoro'), config: pomodoroConfig }),
  z.strictObject({ type: z.literal('clock'), config: clockConfig }),
  z.strictObject({ type: z.literal('link'), config: linkConfig }),
  z.strictObject({ type: z.literal('progress'), config: progressConfig }),
])

export type Widget = z.infer<typeof widgetSchema>
export type WidgetType = Widget['type']
export type ConfigOf<T extends WidgetType> = Extract<Widget, { type: T }>['config']

export const WIDGET_NAMES: Record<WidgetType, string> = {
  note: 'Not',
  todo: 'Yapılacaklar',
  countdown: 'Geri sayım',
  pomodoro: 'Pomodoro',
  clock: 'Saat',
  link: 'Bağlantı',
  progress: 'İlerleme',
}
