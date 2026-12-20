import { Move, PenLine, Pin, PinOff, Trash2 } from 'lucide-react'
import { WIDGET_NAMES, type Widget } from '../../shared/widgets.ts'
import { widgetOf } from '../lib/items.ts'
import type { AnyItem } from '../lib/types.ts'
import { Boundary } from '../ui/Boundary.tsx'
import { Menu, type MenuItem } from '../ui/Menu.tsx'
import { WidgetBody } from '../widgets/WidgetBody.tsx'

export interface CardActions {
  select: (id: string | null) => void
  edit: (id: string) => void
  move: (id: string) => void
  pin: (id: string, pinned: boolean) => void
  remove: (id: string) => void
  change: (id: string, widget: Widget) => void
}

interface Props { item: AnyItem; selected: boolean; leaving: boolean; actions: CardActions }

export const titleOf = (item: AnyItem) => (item.type === 'broken' ? 'Okunamayan kart' : item.config.title)

export function WidgetCard({ item, selected, leaving, actions }: Props) {
  const title = titleOf(item)
  const { id, pinned } = item
  const broken = item.type === 'broken'
  const menu: MenuItem[] = [
    ...(broken ? [] : [{ label: 'Yazarak düzenle', icon: <PenLine size={16} />, onSelect: () => actions.edit(id) }]),
    { label: pinned ? 'Sabitlemeyi kaldır' : 'Yerine sabitle', icon: pinned ? <PinOff size={16} /> : <Pin size={16} />, onSelect: () => actions.pin(id, !pinned) },
    ...(pinned || broken ? [] : [{ label: 'Konum ve boyut', icon: <Move size={16} />, onSelect: () => actions.move(id) }]),
    { label: 'Sil', icon: <Trash2 size={16} />, danger: true, onSelect: () => actions.remove(id) },
  ]
  return (
    <article
      className={`card card--${item.type}`} data-selected={selected} data-leaving={leaving} data-pinned={pinned}
      aria-label={broken ? title : `${WIDGET_NAMES[item.type]}: ${title}`}
      onClick={(e) => { e.stopPropagation(); actions.select(id) }}
    >
      <header className="card-head">
        <h2 title={title}>{title}</h2>
        {pinned && <Pin className="card-pin" size={14} aria-label="Sabitlendi" />}
        <Menu
          label="Kart seçenekleri" items={menu}
          trigger={<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 6h12M3 12h7" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" /></svg>}
        />
      </header>
      <div className="card-body">
        {broken ? (
          <p className="quiet">Bu kartın verisi bozulmuş, gösteremiyorum. Diğer kartların etkilenmedi; bunu menüden silebilirsin.</p>
        ) : (
          <Boundary fallback={<p className="quiet">Bu kart açılırken bir sorun çıktı. Sayfayı yenilemeyi dene.</p>}>
            <WidgetBody id={id} widget={widgetOf(item)} onChange={(w) => actions.change(id, w)} />
          </Boundary>
        )}
      </div>
    </article>
  )
}
