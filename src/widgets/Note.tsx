import { useEffect, useRef, useState } from 'react'
import type { WidgetProps } from './WidgetBody.tsx'

const SAVE_DELAY = 700

export function Note({ config, onChange }: WidgetProps<'note'>) {
  const [draft, setDraft] = useState(config.text)
  const pending = useRef<{ text: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  const save = useRef((_text: string) => {})
  save.current = (text) => onChange({ ...config, text })

  useEffect(() => { if (!pending.current) setDraft(config.text) }, [config.text])

  const flush = () => {
    if (!pending.current) return
    clearTimeout(pending.current.timer)
    const { text } = pending.current
    pending.current = null
    save.current(text)
  }
  useEffect(() => () => flush(), [])

  return (
    <textarea
      className="note-text" aria-label={`${config.title}: not metni`} placeholder="Yazmaya başla…" maxLength={4000} value={draft}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        if (pending.current) clearTimeout(pending.current.timer)
        pending.current = { text, timer: setTimeout(flush, SAVE_DELAY) }
      }}
      onBlur={flush}
    />
  )
}
