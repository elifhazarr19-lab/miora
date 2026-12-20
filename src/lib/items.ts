import { z } from 'zod'
import { widgetSchema, type Widget, type WidgetType } from '../../shared/widgets.ts'
import { COLS, SIZES, anchorRect, clampRect, findFreeSpot, layoutsSchema, placeWithPush, type Breakpoint, type Layouts, type Placed, type Rect } from '../../shared/layout.ts'
import type { LayoutChange } from '../../shared/intent.ts'
import type { AnyItem, CanvasItem } from './types.ts'

const BPS: Breakpoint[] = ['lg', 'sm']

export const rowSchema = z.object({
  id: z.string(),
  type: z.string(),
  config: z.unknown(),
  position: z.unknown(),
  size: z.unknown(),
  pinned: z.boolean(),
})

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function rowToItem(raw: unknown): AnyItem | null {
  const row = rowSchema.safeParse(raw)
  if (!row.success) return null
  const { id, type, config, position, size, pinned } = row.data
  const merge = (bp: Breakpoint) => ({
    ...(isRecord(position) && isRecord(position[bp]) ? position[bp] : {}),
    ...(isRecord(size) && isRecord(size[bp]) ? size[bp] : {}),
  })
  const layouts = layoutsSchema.safeParse({ lg: merge('lg'), sm: merge('sm') })
  const widget = widgetSchema.safeParse({ type, config })
  const safeLayouts: Layouts = layouts.success ? layouts.data : { lg: { x: 0, y: 0, w: 3, h: 3 }, sm: { x: 0, y: 0, w: 4, h: 3 } }
  if (!widget.success) return { id, pinned, layouts: safeLayouts, type: 'broken', config: null }
  return { id, pinned, layouts: safeLayouts, ...widget.data }
}

export const splitLayouts = ({ lg, sm }: Layouts) => ({
  position: { lg: { x: lg.x, y: lg.y }, sm: { x: sm.x, y: sm.y } },
  size: { lg: { w: lg.w, h: lg.h }, sm: { w: sm.w, h: sm.h } },
})

export const widgetOf = (item: CanvasItem): Widget => ({ type: item.type, config: item.config }) as Widget

const placedOn = (items: AnyItem[], bp: Breakpoint): Placed[] =>
  items.map((i) => ({ id: i.id, rect: i.layouts[bp], pinned: i.pinned }))

export function resizeRect(rect: Rect, type: WidgetType, bp: Breakpoint, how: NonNullable<LayoutChange['resize']>): Rect {
  const step = bp === 'lg' ? 2 : 1
  const [dw, dh] = {
    larger: [step, 2], smaller: [-step, -2],
    wider: [step, 0], narrower: [-step, 0],
    taller: [0, 2], shorter: [0, -2],
  }[how] as [number, number]
  return clampRect({ ...rect, w: rect.w + dw, h: rect.h + dh }, type, bp)
}

/** Tek kartın yeni yerini uygular; itilen komşularla birlikte yeni listeyi döndürür. */
export function moveItem(items: AnyItem[], id: string, bp: Breakpoint, rect: Rect): AnyItem[] {
  const next = placeWithPush(placedOn(items, bp), id, rect)
  return items.map((i) => {
    const r = next.get(i.id)
    return r ? { ...i, layouts: { ...i.layouts, [bp]: r } } : i
  })
}

export function changeLayout(items: AnyItem[], id: string, change: LayoutChange): AnyItem[] {
  let result = items
  for (const bp of BPS) {
    const item = result.find((i) => i.id === id)
    if (!item || item.type === 'broken') return result
    let rect = item.layouts[bp]
    if (change.resize) rect = resizeRect(rect, item.type, bp, change.resize)
    if (change.corner) rect = anchorRect(rect, change.corner, result.filter((i) => i.id !== id).map((i) => i.layouts[bp]), bp)
    result = moveItem(result, id, bp, rect)
  }
  return result
}

export function addItem(items: AnyItem[], id: string, widget: Widget, change: LayoutChange | null): AnyItem[] {
  const spot = (bp: Breakpoint) => findFreeSpot(items.map((i) => i.layouts[bp]), SIZES[widget.type][bp].initial, bp)
  const item = { id, pinned: false, layouts: { lg: spot('lg'), sm: spot('sm') }, ...widget } as CanvasItem
  const next = [...items, item]
  return change ? changeLayout(next, id, change) : next
}

export const sameLayouts = (a: Layouts, b: Layouts) =>
  BPS.every((bp) => (['x', 'y', 'w', 'h'] as const).every((k) => a[bp][k] === b[bp][k]))

export { COLS }
