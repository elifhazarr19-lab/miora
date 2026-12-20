import { useNow } from '../lib/hooks.ts'
import { zoneCity, zonedTime } from './format.ts'
import type { WidgetProps } from './WidgetBody.tsx'

export function Clock({ config }: WidgetProps<'clock'>) {
  const now = useNow()
  const t = zonedTime(now, config.timeZone)
  const day = (Number(t.hour) * 60 + Number(t.minute)) / 1440
  const date = new Intl.DateTimeFormat('tr-TR', { timeZone: config.timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  return (
    <div className="clock">
      <time className="clock-time" data-seconds={config.showSeconds}>{t.hour}<span>:</span>{t.minute}{config.showSeconds && <small>{t.second}</small>}</time>
      <div className="clock-day" aria-hidden="true"><span style={{ left: `${day * 100}%` }} /></div>
      <p>{date}<span className="clock-city"> · {zoneCity(config.timeZone)}</span></p>
    </div>
  )
}
