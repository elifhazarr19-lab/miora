import { useNow } from '../lib/hooks.ts'
import { elapsedRatio, formatTarget, pad, remaining } from './format.ts'
import type { WidgetProps } from './WidgetBody.tsx'

export function Countdown({ config }: WidgetProps<'countdown'>) {
  const now = useNow()
  const left = remaining(config.target, now)
  const ratio = elapsedRatio(config.startedAt, config.target, now)
  return (
    <div className="countdown">
      {left.done ? (
        <p className="countdown-done">Vakit geldi.</p>
      ) : (
        <div className="countdown-units" role="timer" aria-label={`${left.days} gün ${left.hours} saat ${left.minutes} dakika kaldı`}>
          <span className="is-main"><b>{left.days}</b><i>gün</i></span>
          <span><b>{pad(left.hours)}</b><i>saat</i></span>
          <span><b>{pad(left.minutes)}</b><i>dakika</i></span>
          <span className="is-seconds"><b>{pad(left.seconds)}</b><i>saniye</i></span>
        </div>
      )}
      <div className="countdown-foot">
        {config.showProgress && (
          <div className="thread" role="progressbar" aria-label="Geçen süre" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <span style={{ width: `${ratio * 100}%` }} />
          </div>
        )}
        <time dateTime={config.target}>{formatTarget(config.target)}</time>
      </div>
    </div>
  )
}
