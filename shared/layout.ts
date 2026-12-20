/** Konum ve boyut kuralları. Widget içeriğinden bilerek ayrıdır. */
import { z } from 'zod'
import type { WidgetType } from './widgets.ts'

export type Breakpoint = 'lg' | 'sm'
export const COLS: Record<Breakpoint, number> = { lg: 12, sm: 4 }
export const MAX_ROWS = 400

export interface Size { w: number; h: number }
export interface Rect extends Size { x: number; y: number }
export type Layouts = Record<Breakpoint, Rect>

const rectFor = (cols: number) =>
  z
    .strictObject({
      x: z.number().int().min(0).max(cols - 1),
      y: z.number().int().min(0).max(MAX_ROWS),
      w: z.number().int().min(1).max(cols),
      h: z.number().int().min(1).max(40),
    })
    .refine((r) => r.x + r.w <= cols, 'Kart tuvalin dışına taşıyor')
export const layoutsSchema = z.strictObject({ lg: rectFor(COLS.lg), sm: rectFor(COLS.sm) })

interface SizeRule { initial: Size; min: Size }
export const SIZES: Record<WidgetType, Record<Breakpoint, SizeRule>> = {
  note: { lg: { initial: { w: 3, h: 5 }, min: { w: 3, h: 3 } }, sm: { initial: { w: 4, h: 5 }, min: { w: 2, h: 3 } } },
  todo: { lg: { initial: { w: 3, h: 6 }, min: { w: 3, h: 4 } }, sm: { initial: { w: 4, h: 6 }, min: { w: 3, h: 4 } } },
  countdown: { lg: { initial: { w: 4, h: 4 }, min: { w: 3, h: 4 } }, sm: { initial: { w: 4, h: 4 }, min: { w: 3, h: 4 } } },
  pomodoro: { lg: { initial: { w: 3, h: 5 }, min: { w: 3, h: 5 } }, sm: { initial: { w: 4, h: 5 }, min: { w: 3, h: 5 } } },
  clock: { lg: { initial: { w: 3, h: 3 }, min: { w: 2, h: 3 } }, sm: { initial: { w: 2, h: 3 }, min: { w: 2, h: 3 } } },
  link: { lg: { initial: { w: 3, h: 3 }, min: { w: 3, h: 3 } }, sm: { initial: { w: 2, h: 3 }, min: { w: 2, h: 3 } } },
  progress: { lg: { initial: { w: 3, h: 4 }, min: { w: 3, h: 4 } }, sm: { initial: { w: 4, h: 4 }, min: { w: 2, h: 4 } } },
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function clampRect(rect: Rect, type: WidgetType, bp: Breakpoint): Rect {
  const { min } = SIZES[type][bp]
  const w = Math.min(COLS[bp], Math.max(min.w, Math.round(rect.w)))
  const h = Math.min(40, Math.max(min.h, Math.round(rect.h)))
  return {
    w,
    h,
    x: Math.min(COLS[bp] - w, Math.max(0, Math.round(rect.x))),
    y: Math.min(MAX_ROWS, Math.max(0, Math.round(rect.y))),
  }
}

/** Soldan sağa, yukarıdan aşağıya ilk boş yer. */
export function findFreeSpot(taken: Rect[], size: Size, bp: Breakpoint, fromY = 0): Rect {
  for (let y = fromY; y < MAX_ROWS; y++) {
    for (let x = 0; x + size.w <= COLS[bp]; x++) {
      const rect = { x, y, ...size }
      if (!taken.some((t) => overlaps(t, rect))) return rect
    }
  }
  return { x: 0, y: MAX_ROWS, ...size }
}

export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom' | 'left' | 'right' | 'center'

/** Köşe adını ızgara koordinatına çevirir. */
export function anchorRect(current: Rect, corner: Corner, others: Rect[], bp: Breakpoint): Rect {
  const right = COLS[bp] - current.w
  const middle = Math.floor(right / 2)
  const bottom = others.reduce((max, r) => Math.max(max, r.y + r.h), 0)
  const x = corner.includes('left') ? 0 : corner.includes('right') ? right : corner === 'center' ? middle : current.x
  const y = corner.includes('top') ? 0 : corner.includes('bottom') ? Math.max(0, bottom) : corner === 'center' ? 2 : current.y
  return { ...current, x, y }
}

export interface Placed { id: string; rect: Rect; pinned: boolean }

/**
 * Bir kartı istenen yere koyar; altında kalanları aşağı iter.
 * Sabitlenmiş kartlar kıpırdamaz: yer onlarla çakışırsa en yakın boş satıra inilir.
 */
export function placeWithPush(items: Placed[], id: string, wanted: Rect): Map<string, Rect> {
  const others = items.filter((i) => i.id !== id)
  const fixed = others.filter((i) => i.pinned).map((i) => i.rect)
  const settle = (rect: Rect, placed: Rect[]) => {
    let next = rect
    for (;;) {
      const hit = placed.filter((p) => overlaps(p, next))
      if (hit.length === 0) return next
      next = { ...next, y: Math.min(...hit.map((p) => p.y + p.h)) }
    }
  }
  const target = settle(wanted, fixed)
  const placed = [...fixed, target]
  const result = new Map<string, Rect>([[id, target]])
  for (const item of others.filter((i) => !i.pinned).sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)) {
    const rect = settle(item.rect, placed)
    placed.push(rect)
    result.set(item.id, rect)
  }
  return result
}
