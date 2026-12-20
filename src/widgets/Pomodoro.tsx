import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { readLocal, useNow, writeLocal } from '../lib/hooks.ts'
import { pad } from './format.ts'
import type { WidgetProps } from './WidgetBody.tsx'

interface Timer { phase: 'focus' | 'break'; endsAt: number | null; left: number; length: string }
const isTimer = (v: unknown): v is Timer => {
  const t = v as Timer | null
  return !!t && (t.phase === 'focus' || t.phase === 'break') && (t.endsAt === null || Number.isFinite(t.endsAt)) && Number.isFinite(t.left) && typeof t.length === 'string'
}
const TICKS = 30

export function Pomodoro({ id, config }: WidgetProps<'pomodoro'>) {
  const key = `miora:pomodoro:${id}`
  const length = `${config.focusMinutes}/${config.breakMinutes}`
  const duration = (phase: Timer['phase']) => (phase === 'focus' ? config.focusMinutes : config.breakMinutes) * 60_000
  const fresh = (phase: Timer['phase'] = 'focus'): Timer => ({ phase, endsAt: null, left: duration(phase), length })
  const [timer, setTimer] = useState<Timer>(() => {
    const saved = readLocal(key, isTimer, fresh())
    return saved.length === length ? saved : fresh()
  })
  const [announcement, setAnnouncement] = useState('')
  const now = useNow(500)
  const left = timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - now)
  const total = duration(timer.phase)
  const running = timer.endsAt !== null

  const change = (next: Timer) => { setTimer(next); writeLocal(key, next) }

  useEffect(() => { if (timer.length !== length) change(fresh()) })
  useEffect(() => {
    if (!running || left > 0) return
    const next = timer.phase === 'focus' ? 'break' : 'focus'
    setAnnouncement(next === 'break' ? 'Odak süresi bitti, mola hazır.' : 'Mola bitti, yeni odak hazır.')
    change(fresh(next))
  })

  const toggle = () => {
    setAnnouncement('')
    change(running ? { ...timer, endsAt: null, left } : { ...timer, endsAt: Date.now() + timer.left })
  }
  const seconds = Math.ceil(left / 1000)
  const lit = Math.ceil((left / total) * TICKS)

  return (
    <div className="pomodoro" data-phase={timer.phase} data-running={running}>
      <div className="pomodoro-phases" aria-hidden="true">
        <span data-on={timer.phase === 'focus'}>Odak {config.focusMinutes}</span>
        <span data-on={timer.phase === 'break'}>Mola {config.breakMinutes}</span>
      </div>
      <p className="pomodoro-time" role="timer" aria-label={`${timer.phase === 'focus' ? 'Odak' : 'Mola'}: ${Math.floor(seconds / 60)} dakika ${seconds % 60} saniye kaldı`}>
        {pad(Math.floor(seconds / 60))}<span>:</span>{pad(seconds % 60)}
      </p>
      <div className="pomodoro-ticks" aria-hidden="true">
        {Array.from({ length: TICKS }, (_, i) => <span key={i} data-on={i < lit} />)}
      </div>
      <div className="pomodoro-controls">
        <button type="button" className="button button--small button--rose" onClick={toggle}>
          {running ? <Pause size={15} /> : <Play size={15} />}{running ? 'Duraklat' : timer.left < total ? 'Sürdür' : 'Başlat'}
        </button>
        <button type="button" className="icon-button" aria-label="Sıfırla" data-tip="Sıfırla" disabled={!running && timer.phase === 'focus' && timer.left === total} onClick={() => { setAnnouncement(''); change(fresh()) }}>
          <RotateCcw size={16} />
        </button>
      </div>
      <p className="pomodoro-note" role="status">{announcement}</p>
    </div>
  )
}
