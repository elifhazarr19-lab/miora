import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { formatNumber } from './format.ts'
import type { WidgetProps } from './WidgetBody.tsx'

export function Progress({ config, onChange }: WidgetProps<'progress'>) {
  const { current, target, unit } = config
  const [draft, setDraft] = useState<string | null>(null)
  const percent = Math.round((current / target) * 100)
  const step = target <= 20 ? 1 : Math.max(1, Math.round(target / 20))
  const set = (value: number) => {
    const next = Math.min(target, Math.max(0, value))
    if (Number.isFinite(next) && next !== current) onChange({ ...config, current: next })
  }
  const commit = () => {
    if (draft !== null && draft.trim()) set(Number(draft.replace(',', '.')))
    setDraft(null)
  }
  return (
    <div className="progress">
      <p className="progress-percent"><b>{percent}</b><span>%</span></p>
      <div className="progress-track" role="progressbar" aria-label={config.title} aria-valuemin={0} aria-valuemax={target} aria-valuenow={current}>
        <span style={{ width: `${(current / target) * 100}%` }} />
      </div>
      <div className="progress-row">
        <label>
          <input aria-label="Mevcut değer" inputMode="decimal" value={draft ?? formatNumber(current).replaceAll('.', '')} style={{ width: `${Math.max(1, (draft ?? formatNumber(current)).length) + 0.6}ch` }}
            onFocus={(e) => { setDraft(String(current).replace('.', ',')); e.target.select() }} onChange={(e) => setDraft(e.target.value)}
            onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setDraft(null) }} />
          <span>/ {formatNumber(target)} {unit}</span>
        </label>
        <span className="progress-steps">
          <button type="button" className="icon-button" aria-label={`${step} azalt`} disabled={current <= 0} onClick={() => set(current - step)}><Minus size={15} /></button>
          <button type="button" className="icon-button" aria-label={`${step} artır`} disabled={current >= target} onClick={() => set(current + step)}><Plus size={15} /></button>
        </span>
      </div>
    </div>
  )
}
