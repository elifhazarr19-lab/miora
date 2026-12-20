import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { Canvas, breakpointOf } from './canvas/Canvas.tsx'
import { EmptyCanvas } from './canvas/EmptyCanvas.tsx'
import { PlaceDialog } from './canvas/PlaceDialog.tsx'
import { titleOf, type CardActions } from './canvas/WidgetCard.tsx'
import { CommandDock } from './command/CommandDock.tsx'
import { Sheet } from './command/Sheet.tsx'
import { readAnswer, useCommand } from './command/useCommand.ts'
import { readLocal, useNow, writeLocal } from './lib/hooks.ts'
import type { Account, CanvasStore, IntentClient } from './lib/types.ts'
import { useCanvas } from './lib/useCanvas.ts'
import { Wordmark } from './ui/Brand.tsx'
import { Dialog } from './ui/Dialog.tsx'
import { Menu } from './ui/Menu.tsx'
import { Toasts, useToasts } from './ui/Toasts.tsx'

interface Props { account: Account; store: CanvasStore; intent: IntentClient; onSignOut: () => Promise<void> }

const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
const greeting = (hour: number) => (hour < 5 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const currentBp = () => breakpointOf(document.querySelector('.canvas-grid')?.clientWidth ?? innerWidth)

export function Workspace({ account, store, intent, onSignOut }: Props) {
  const { toasts, push, dismiss } = useToasts()
  const fail = useCallback((text: string) => push(text, 'error'), [push])
  const canvas = useCanvas(store, fail)
  const command = useCommand(intent)
  const [text, setText] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [leavingId, setLeavingId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ kind: 'signout' | 'privacy' } | { kind: 'delete' | 'place'; id: string } | null>(null)
  const historyKey = `miora:istekler:${account.id}`
  const [history, setHistory] = useState(() => readLocal(historyKey, isTextList, []))
  const input = useRef<HTMLTextAreaElement>(null)
  const now = new Date(useNow(30_000))

  const { items, status } = canvas
  const { state, setState } = command
  const selected = items.find((i) => i.id === selectedId)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, dialog')) { e.preventDefault(); input.current?.focus() }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const reveal = (id: string) =>
    requestAnimationFrame(() => document.querySelector(`[data-item="${id}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))

  const removeItem = async (id: string) => {
    setLeavingId(id)
    await wait(180)
    setLeavingId(null)
    setSelectedId((s) => (s === id ? null : s))
    return canvas.remove(id)
  }

  const accept = async () => {
    if (state.stage !== 'proposal') return
    const { proposal, prompt } = state
    setState({ stage: 'saving', prompt, proposal })
    let ok = false
    let done = ''
    if (proposal.action === 'create') {
      const id = await canvas.add(proposal.widget, proposal.layout)
      ok = id !== null
      done = 'Tuvaline serildi.'
      if (id) reveal(id)
    } else if (proposal.action === 'update') {
      ok = await canvas.update(proposal.targetId, proposal.widget, proposal.layout)
      done = 'Kart güncellendi.'
      reveal(proposal.targetId)
    } else if (proposal.action === 'delete') {
      ok = await removeItem(proposal.targetId)
      done = 'Kart silindi.'
    }
    setState(ok ? { stage: 'saved', text: done } : { stage: 'error', prompt, text: 'Kaydedemedim, tuvalin değişmedi. Yeniden deneyebilirsin.' })
    input.current?.focus({ preventScroll: true })
  }

  const reject = () => {
    command.cancel()
    input.current?.focus({ preventScroll: true })
  }

  const send = (prompt: string, target = selectedId) => {
    if (state.stage === 'proposal' && ['create', 'update', 'delete'].includes(state.proposal.action)) {
      const answer = readAnswer(prompt)
      if (answer) {
        setText('')
        if (answer === 'yes') void accept()
        else reject()
        return
      }
    }
    const next = [prompt, ...history.filter((h) => h !== prompt)].slice(0, 20)
    setHistory(next)
    writeLocal(historyKey, next)
    setText('')
    void command.send(prompt, target)
  }

  // Hata olursa yazılan istek kaybolmasın.
  useEffect(() => { if (state.stage === 'error') setText((t) => t || state.prompt) }, [state])

  const { setPinned, update } = canvas
  const actions = useMemo<CardActions>(() => ({
    select: setSelectedId,
    edit: (id) => { setSelectedId(id); requestAnimationFrame(() => input.current?.focus()) },
    move: (id) => setDialog({ kind: 'place', id }),
    pin: (id, pinned) => void setPinned(id, pinned).then((ok) => ok && push(pinned ? 'Kart yerine sabitlendi.' : 'Kart yeniden taşınabilir.')),
    remove: (id) => setDialog({ kind: 'delete', id }),
    change: (id, widget) => void update(id, widget),
  }), [setPinned, update, push])

  const target = dialog && 'id' in dialog ? items.find((i) => i.id === dialog.id) : undefined
  const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(now)

  return (
    <div className="workspace">
      <a className="skip" href="#command">Komut alanına geç</a>
      <header className="topbar">
        <Wordmark />
        <Menu label="Hesap" className="account" trigger={<span aria-hidden="true">{account.name.charAt(0).toLocaleUpperCase('tr-TR')}</span>}
          header={<p className="menu-title"><b>{account.name}</b><br />{account.email}</p>}
          items={[{ label: 'Çıkış yap', icon: <LogOut size={16} />, onSelect: () => setDialog({ kind: 'signout' }) }]} />
      </header>
      <main className="canvas" onClick={() => setSelectedId(null)}>
        <div className="masthead">
          <h1>{greeting(now.getHours())}, {account.name}</h1>
          <p><span>{date}</span>{status === 'ready' && items.length > 0 && <span>{items.length} kart serili</span>}</p>
        </div>
        {status === 'loading' && <div className="skeleton" role="status" aria-label="Tuvalin yükleniyor"><span /><span /><span /></div>}
        {status === 'error' && (
          <section className="load-error" role="alert">
            <h2>Tuvaline ulaşamadım.</h2>
            <p>Kartların silinmedi; yalnızca şu an getiremiyorum.</p>
            <button type="button" className="button button--primary" onClick={() => void canvas.reload()}>Yeniden dene</button>
          </section>
        )}
        {status === 'ready' && items.length === 0 && <EmptyCanvas onPick={(t) => { setText(t); input.current?.focus() }} />}
        {status === 'ready' && items.length > 0 && (
          <Canvas items={items} selectedId={selectedId} leavingId={leavingId} actions={actions} onPlace={(id, bp, rect) => void canvas.place(id, bp, rect)} />
        )}
      </main>
      <CommandDock
        inputRef={input} text={text} setText={setText} state={state} history={history}
        selectedTitle={selected && selected.type !== 'broken' ? titleOf(selected) : null} onClearSelection={() => setSelectedId(null)}
        onSend={send} onCancel={command.cancel} onPrivacy={() => setDialog({ kind: 'privacy' })}
      >
        {(state.stage === 'proposal' || state.stage === 'saving') && (
          <Sheet proposal={state.proposal} items={items} saving={state.stage === 'saving'} onAccept={() => void accept()} onReject={reject}
            onChoose={(id) => { setSelectedId(id); send(state.prompt, id) }} />
        )}
      </CommandDock>
      {dialog?.kind === 'signout' && (
        <Dialog title="Çıkış yapılsın mı?" onClose={() => setDialog(null)} actions={<>
          <button type="button" className="button button--quiet" onClick={() => setDialog(null)}>Kal</button>
          <button type="button" className="button button--primary" onClick={() => { setDialog(null); onSignOut().catch(() => fail('Çıkış yapılamadı. Yeniden dene.')) }}>Çıkış yap</button>
        </>}><p>Kartların kayıtlı. Döndüğünde aynı yerde olacaklar.</p></Dialog>
      )}
      {dialog?.kind === 'privacy' && (
        <Dialog title="Yazdıkların nereye gidiyor?" onClose={() => setDialog(null)} actions={
          <button type="button" className="button button--primary" onClick={() => setDialog(null)}>Anladım</button>
        }>
          <p>Her istekte yazdığın cümle ve tuvalindeki kartların içeriği Google Gemini’ye gönderilir.</p>
          <p>MIORA Gemini’nin ücretsiz katmanını kullanır. Google bu içerikleri kendi ürünlerini geliştirmek için kullanabilir.</p>
          <p>Bu yüzden şifre, T.C. kimlik numarası, kart veya banka bilgisi, sağlık bilgisi gibi özel şeyleri isteklerine ve kartlarına yazma.</p>
        </Dialog>
      )}
      {dialog?.kind === 'delete' && target && (
        <Dialog title="Kart silinsin mi?" onClose={() => setDialog(null)} actions={<>
          <button type="button" className="button button--quiet" onClick={() => setDialog(null)}>Vazgeç</button>
          <button type="button" className="button button--danger" onClick={() => { setDialog(null); void removeItem(target.id).then((ok) => ok && push('Kart silindi.')) }}>Sil</button>
        </>}><p>“{titleOf(target)}” tuvalinden kalkacak. Bu işlem geri alınamaz.</p></Dialog>
      )}
      {dialog?.kind === 'place' && target && target.type !== 'broken' && (
        <PlaceDialog item={target} bp={currentBp()} onClose={() => setDialog(null)} onPlace={(rect) => void canvas.place(target.id, currentBp(), rect)} />
      )}
      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  )
}
