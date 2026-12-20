import { useEffect, useRef, useState } from 'react'
import { WIDGET_NAMES, type Widget } from '../../shared/widgets.ts'
import type { LayoutChange, Proposal } from '../../shared/intent.ts'
import { SIZES } from '../../shared/layout.ts'
import { titleOf } from '../canvas/WidgetCard.tsx'
import { widgetOf } from '../lib/items.ts'
import type { AnyItem } from '../lib/types.ts'
import { Boundary } from '../ui/Boundary.tsx'
import { WidgetBody } from '../widgets/WidgetBody.tsx'

const CORNERS: Record<NonNullable<LayoutChange['corner']>, string> = {
  'top-left': 'sol üst köşe', 'top-right': 'sağ üst köşe', 'bottom-left': 'sol alt köşe', 'bottom-right': 'sağ alt köşe',
  top: 'en üst', bottom: 'en alt', left: 'sol kenar', right: 'sağ kenar', center: 'orta',
}
const RESIZES: Record<NonNullable<LayoutChange['resize']>, string> = {
  larger: 'büyüyecek', smaller: 'küçülecek', wider: 'genişleyecek', narrower: 'daralacak', taller: 'uzayacak', shorter: 'kısalacak',
}

function PreviewCard({ widget, label }: { widget: Widget; label?: string }) {
  return (
    <figure className="preview">
      {label && <figcaption>{label}</figcaption>}
      <div className={`card card--${widget.type}`} inert style={{ height: SIZES[widget.type].lg.initial.h * 56 - 16 }}>
        <div className="card-head"><h2>{widget.config.title}</h2></div>
        <div className="card-body">
          <Boundary fallback={<p className="quiet">Önizleme çizilemedi.</p>}>
            <WidgetBody id="onizleme" widget={widget} onChange={() => {}} />
          </Boundary>
        </div>
      </div>
    </figure>
  )
}

interface Props {
  proposal: Proposal
  items: AnyItem[]
  saving: boolean
  onAccept: () => void
  onReject: () => void
  onChoose: (id: string) => void
}

export function Sheet({ proposal, items, saving, onAccept, onReject, onChoose }: Props) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [proposal])
  const current = 'targetId' in proposal ? items.find((i) => i.id === proposal.targetId) : undefined
  // Tuval, kayıt bitmeden güncellenir; pencere bu sırada onaylanan hâli göstermeyi sürdürür.
  const [approved, setApproved] = useState(current)
  if (!saving && approved !== current) setApproved(current)
  const target = saving ? approved : current
  const missing = 'targetId' in proposal && (!target || target.type === 'broken')
  const before = target && target.type !== 'broken' ? widgetOf(target) : null
  const contentChanged = proposal.action === 'update' && JSON.stringify(before) !== JSON.stringify(proposal.widget)
  const layout = 'layout' in proposal ? proposal.layout : null
  const moves = [
    ...(layout?.corner ? [`Yeri: ${CORNERS[layout.corner]}`] : []),
    ...(layout?.resize ? [`Boyutu: ${RESIZES[layout.resize]}`] : []),
  ]
  const eyebrow = {
    create: proposal.action === 'create' ? `${WIDGET_NAMES[proposal.widget.type]} önizlemesi` : '',
    update: 'Değişiklik önizlemesi', delete: 'Silme onayı', clarify: 'Bir şeyi netleştirelim', unsupported: 'Bunu yapamıyorum',
  }[proposal.action]
  const askable = !missing && (proposal.action === 'create' || proposal.action === 'update' || proposal.action === 'delete')

  return (
    <section ref={ref} className="sheet" tabIndex={-1} aria-label={eyebrow} data-action={proposal.action}
      onKeyDown={(e) => { if (e.key === 'Escape' && !saving) onReject() }}>
      <div className="sheet-text">
        <p className="sheet-eyebrow">{eyebrow}</p>
        <p className="sheet-message">{missing ? 'Değiştirmek istediğin kartı tuvalde bulamadım. Silinmiş olabilir.' : proposal.message}</p>
        {moves.length > 0 && <ul className="sheet-moves">{moves.map((m) => <li key={m}>{m}</li>)}</ul>}
        {proposal.action === 'clarify' && proposal.candidateIds.length > 0 && (
          <ul className="sheet-choices">
            {proposal.candidateIds.flatMap((id) => {
              const item = items.find((i) => i.id === id)
              return item && item.type !== 'broken'
                ? [<li key={id}><button type="button" className="button button--quiet" onClick={() => onChoose(id)}>{titleOf(item)} <small>{WIDGET_NAMES[item.type]}</small></button></li>]
                : []
            })}
          </ul>
        )}
      </div>
      {askable && (
        <div className="sheet-preview">
          {proposal.action === 'create' && <PreviewCard widget={proposal.widget} />}
          {proposal.action === 'update' && before && contentChanged && <><PreviewCard widget={before} label="Şimdi" /><PreviewCard widget={proposal.widget} label="Sonra" /></>}
          {proposal.action === 'delete' && before && <PreviewCard widget={before} />}
        </div>
      )}
      <div className="sheet-actions">
        {askable ? (
          <>
            <p>{proposal.action === 'delete' ? 'Sileyim mi?' : 'Saklayayım mı?'}</p>
            <button type="button" className="button button--quiet" disabled={saving} onClick={onReject}>Vazgeç</button>
            <button type="button" className={`button ${proposal.action === 'delete' ? 'button--danger' : 'button--primary'}`} disabled={saving} onClick={onAccept}>
              {saving ? 'Kaydediliyor…' : proposal.action === 'delete' ? 'Sil' : 'Sakla'}
            </button>
          </>
        ) : (
          <button type="button" className="button button--quiet" onClick={onReject}>Kapat</button>
        )}
      </div>
    </section>
  )
}
