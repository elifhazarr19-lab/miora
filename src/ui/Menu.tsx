import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface MenuItem { label: string; icon?: ReactNode; danger?: boolean; onSelect: () => void }
interface Props { label: string; trigger: ReactNode; className?: string; items: MenuItem[]; header?: ReactNode }

/** Düğme ile menü arası ve ekran kenarı payı (px). */
const GAP = 6
const EDGE = 8
/** Bu kadar oynayan bir basış artık dokunuş değil, kaydırmadır (px). */
const TAP_SLOP = 10

export function Menu({ label, trigger, className = 'icon-button', items, header }: Props) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()

  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  /**
   * Menü açıkken düğmesini kare kare izler. Sayfa kayabilir, kart yerleşme animasyonunda olabilir,
   * pencere boyutu değişebilir; hepsinde yer aynı ölçümden gelir. Yalnızca düğme ekrandan çıkınca kapanır.
   */
  useLayoutEffect(() => {
    if (!open) return
    let frame = 0
    const follow = () => {
      const b = button.current?.getBoundingClientRect()
      const p = panel.current
      if (!b || !p) return
      if (b.bottom < 0 || b.top > innerHeight) {
        setOpen(false)
        return
      }
      // offsetWidth/Height: açılış animasyonunun dönüşümünden etkilenmez.
      const below = b.bottom + GAP
      const fits = below + p.offsetHeight <= innerHeight - EDGE
      p.style.left = `${Math.max(EDGE, Math.min(b.right - p.offsetWidth, innerWidth - p.offsetWidth - EDGE))}px`
      p.style.top = `${fits ? below : Math.max(EDGE, b.top - p.offsetHeight - GAP)}px`
      frame = requestAnimationFrame(follow)
    }
    follow()
    panel.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true })
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    // Dışarıda basıp yerinden oynatmadan bırakmak kapatır; kaydırmak veya sürüklemek kapatmaz.
    // click kullanılamaz: sürükleme kütüphanesi kart başlıklarında dokunmatik click üretimini engelliyor.
    let press: { id: number; x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      const inside = panel.current?.contains(e.target as Node) || button.current?.contains(e.target as Node)
      press = inside ? null : { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const up = (e: PointerEvent) => {
      if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TAP_SLOP) setOpen(false)
      press = null
    }
    const cancel = () => { press = null }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    addEventListener('pointerdown', down, true)
    addEventListener('pointerup', up, true)
    addEventListener('pointercancel', cancel, true)
    addEventListener('keydown', escape, true)
    return () => {
      removeEventListener('pointerdown', down, true)
      removeEventListener('pointerup', up, true)
      removeEventListener('pointercancel', cancel, true)
      removeEventListener('keydown', escape, true)
    }
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = [...(panel.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const at = all.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => { e.preventDefault(); all[(i + all.length) % all.length]?.focus() }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(-1)
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <>
      <button
        ref={button} type="button" className={className} aria-label={label} data-tip={open ? undefined : label}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
      >
        {trigger}
      </button>
      {open && createPortal(
        <div ref={panel} id={id} role="menu" aria-label={label} className="menu" onKeyDown={onKeyDown} onClick={(e) => e.stopPropagation()}>
          {header}
          {items.map((item, i) => (
            <button key={`${i}-${item.label}`} type="button" role="menuitem" tabIndex={-1} className={item.danger ? 'is-danger' : ''}
              onClick={() => { close(); item.onSelect() }}>
              {item.icon}<span>{item.label}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
