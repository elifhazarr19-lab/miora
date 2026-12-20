import { useMemo, type Ref } from 'react'
import { GridLayout, noCompactor, useContainerWidth, type LayoutItem } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import { COLS, SIZES, type Breakpoint, type Rect } from '../../shared/layout.ts'
import type { AnyItem } from '../lib/types.ts'
import { WidgetCard, type CardActions } from './WidgetCard.tsx'

export const ROW = 40
interface Props {
  items: AnyItem[]
  selectedId: string | null
  leavingId: string | null
  actions: CardActions
  onPlace: (id: string, bp: Breakpoint, rect: Rect) => void
}

export const breakpointOf = (width: number): Breakpoint => (width >= 880 ? 'lg' : 'sm')

const handle = (_axis: string, ref: Ref<HTMLElement>) => (
  <span ref={ref as Ref<HTMLSpanElement>} className="resize-grip react-resizable-handle" aria-hidden="true">
    <svg width="14" height="14" viewBox="0 0 14 14"><path d="M13 5v6.500a1.500 1.500 0 0 1-1.500 1.500H5" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" /></svg>
  </span>
)

export function Canvas({ items, selectedId, leavingId, actions, onPlace }: Props) {
  const { width, mounted, containerRef } = useContainerWidth({ measureBeforeMount: true })
  const bp = breakpointOf(width)
  const gap = bp === 'lg' ? 16 : 12

  const layout = useMemo<LayoutItem[]>(
    () => items.map((item) => {
      const min = item.type === 'broken' ? { w: 2, h: 3 } : SIZES[item.type][bp].min
      return { i: item.id, ...item.layouts[bp], minW: min.w, minH: min.h, static: item.pinned }
    }),
    [items, bp],
  )
  const commit = (_layout: unknown, _old: unknown, next: LayoutItem | null | undefined) => {
    if (next) onPlace(next.i, bp, { x: next.x, y: next.y, w: next.w, h: next.h })
  }

  return (
    <div ref={containerRef} className="canvas-grid" data-bp={bp}>
      {mounted && (
        <GridLayout
          width={width} layout={layout} compactor={noCompactor}
          gridConfig={{ cols: COLS[bp], rowHeight: ROW, margin: [gap, gap], containerPadding: [0, 0] }}
          dragConfig={{ handle: '.card-head', cancel: 'button' }}
          resizeConfig={{ handles: ['se'], handleComponent: handle }}
          onDragStop={commit} onResizeStop={commit}
        >
          {items.map((item) => (
            <div key={item.id} data-item={item.id}>
              <WidgetCard item={item} selected={item.id === selectedId} leaving={item.id === leavingId} actions={actions} />
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  )
}
