import type { ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus } from 'lucide-react'
import { clampRect, type Breakpoint, type Rect } from '../../shared/layout.ts'
import type { CanvasItem } from '../lib/types.ts'
import { Dialog } from '../ui/Dialog.tsx'

interface Props { item: CanvasItem; bp: Breakpoint; onPlace: (rect: Rect) => void; onClose: () => void }

/** Sürüklemenin klavye ve dokunmatik karşılığı. */
export function PlaceDialog({ item, bp, onPlace, onClose }: Props) {
  const rect = item.layouts[bp]
  const button = (label: string, icon: ReactNode, patch: Partial<Rect>) => {
    const next = clampRect({ ...rect, ...patch }, item.type, bp)
    const same = next.x === rect.x && next.y === rect.y && next.w === rect.w && next.h === rect.h
    return <button type="button" className="icon-button icon-button--framed" aria-label={label} disabled={same} onClick={() => onPlace(next)}>{icon}</button>
  }
  return (
    <Dialog title="Konum ve boyut" onClose={onClose} actions={<button type="button" className="button button--primary" onClick={onClose}>Tamam</button>}>
      <p>“{item.config.title}” her dokunuşta bir adım değişir.</p>
      <div className="place">
        <div className="place-cross">
          {button('Yukarı taşı', <ArrowUp size={18} />, { y: rect.y - 1 })}
          {button('Sola taşı', <ArrowLeft size={18} />, { x: rect.x - 1 })}
          {button('Sağa taşı', <ArrowRight size={18} />, { x: rect.x + 1 })}
          {button('Aşağı taşı', <ArrowDown size={18} />, { y: rect.y + 1 })}
        </div>
        <div className="place-size">
          <span>Genişlik</span>{button('Daralt', <Minus size={18} />, { w: rect.w - 1 })}<b>{rect.w}</b>{button('Genişlet', <Plus size={18} />, { w: rect.w + 1 })}
          <span>Yükseklik</span>{button('Kısalt', <Minus size={18} />, { h: rect.h - 1 })}<b>{rect.h}</b>{button('Uzat', <Plus size={18} />, { h: rect.h + 1 })}
        </div>
      </div>
    </Dialog>
  )
}
