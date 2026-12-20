import { useCallback, useRef, useState } from 'react'

interface Toast { id: number; text: string; tone: 'ok' | 'error' }

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(0)
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = next.current++
    setToasts((all) => [...all.slice(-2), { id, text, tone }])
    setTimeout(() => dismiss(id), tone === 'ok' ? 3200 : 7000)
  }, [dismiss])
  return { toasts, push, dismiss }
}

export function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone}`}>
          <span>{t.text}</span>
          <button type="button" aria-label="Bildirimi kapat" onClick={() => dismiss(t.id)}>Kapat</button>
        </div>
      ))}
    </div>
  )
}
