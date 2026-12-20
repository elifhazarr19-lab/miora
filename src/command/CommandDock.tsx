import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { ArrowUp, History, Square, X } from 'lucide-react'
import { MAX_PROMPT } from '../../shared/intent.ts'
import { Menu } from '../ui/Menu.tsx'
import type { CommandState } from './useCommand.ts'

const STEPS = ['Gönderiliyor', 'Çözümleniyor', 'Hazırlanıyor', 'Onayını bekliyor'] as const

function Status({ state }: { state: CommandState }) {
  if (state.stage === 'idle') return null
  if (state.stage === 'error') return <p className="dock-error">{state.text}</p>
  if (state.stage === 'saved') return <p className="dock-saved"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.500l4 4 8-9" pathLength={1} /></svg>{state.text}</p>
  if (state.stage === 'saving') return <p>Kaydediliyor…</p>
  if (state.stage === 'proposal') {
    if (state.proposal.action === 'unsupported') return null
    if (state.proposal.action === 'clarify') return <p>Cevabını bekliyorum.</p>
  }
  const at = state.stage === 'received' ? 0 : state.stage === 'analysing' ? 1 : state.stage === 'preparing' ? 2 : 3
  return (
    <ol className="dock-steps" aria-label="İsteğin durumu">
      {STEPS.map((step, i) => <li key={step} data-state={i < at ? 'done' : i === at ? 'now' : 'next'} aria-current={i === at ? 'step' : undefined}>{step}</li>)}
    </ol>
  )
}

interface Props {
  inputRef: RefObject<HTMLTextAreaElement | null>
  text: string
  setText: (text: string) => void
  state: CommandState
  history: string[]
  selectedTitle: string | null
  onClearSelection: () => void
  onSend: (text: string) => void
  onCancel: () => void
  onPrivacy: () => void
  children?: ReactNode
}

export function CommandDock({ inputRef, text, setText, state, history, selectedTitle, onClearSelection, onSend, onCancel, onPrivacy, children }: Props) {
  const [recall, setRecall] = useState(-1)
  const form = useRef<HTMLFormElement>(null)
  const busy = state.stage === 'received' || state.stage === 'analysing' || state.stage === 'preparing' || state.stage === 'saving'

  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }, [text, inputRef])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.trim()
    if (!clean || busy) return
    setRecall(-1)
    onSend(clean)
  }
  const step = (next: number) => {
    setRecall(next)
    setText(history[next] ?? '')
  }

  return (
    <div className="dock">
      {children}
      <div className="dock-status" role="status" aria-live="polite"><Status state={state} /></div>
      <form ref={form} className="dock-strip" data-busy={busy} data-error={state.stage === 'error'} onSubmit={submit}>
        <span className="dock-roll" aria-hidden="true" />
        <div className="dock-field">
          {selectedTitle && (
            <span className="dock-chip"><span>Seçili: <b>{selectedTitle}</b></span>
              <button type="button" aria-label="Seçimi kaldır" onClick={onClearSelection}><X size={14} /></button>
            </span>
          )}
          <label htmlFor="command" className="sr-only">Ne istediğini yaz</label>
          <textarea
            id="command" ref={inputRef} rows={1} maxLength={MAX_PROMPT} value={text} disabled={state.stage === 'saving'}
            placeholder={state.stage === 'proposal' ? 'Evet mi, hayır mı?' : selectedTitle ? 'Bu kartta ne değişsin?' : 'Neye ihtiyacın var?'}
            onChange={(e) => { setText(e.target.value); setRecall(-1) }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); form.current?.requestSubmit() }
              else if (e.key === 'Escape') onCancel()
              else if (e.key === 'ArrowUp' && (text === '' || recall >= 0) && recall < history.length - 1) { e.preventDefault(); step(recall + 1) }
              else if (e.key === 'ArrowDown' && recall >= 0) { e.preventDefault(); step(recall - 1) }
            }}
          />
        </div>
        {history.length > 0 && (
          <Menu label="Önceki istekler" trigger={<History size={18} />} header={<p className="menu-title">Önceki istekler</p>}
            items={history.slice(0, 6).map((h) => ({ label: h, onSelect: () => { setText(h); requestAnimationFrame(() => inputRef.current?.focus()) } }))} />
        )}
        {busy && state.stage !== 'saving' ? (
          <button type="button" className="dock-send" aria-label="İsteği durdur" data-tip="Durdur" onClick={onCancel}><Square size={14} fill="currentColor" /></button>
        ) : (
          <button type="submit" className="dock-send" aria-label="Gönder" data-tip="Gönder" disabled={!text.trim() || busy}><ArrowUp size={20} /></button>
        )}
      </form>
      <p className="dock-note">İstek ve kartların Google Gemini ile işlenir; hassas bilgi yazma. <button type="button" className="text-button" onClick={onPrivacy}>Ayrıntı</button></p>
    </div>
  )
}
