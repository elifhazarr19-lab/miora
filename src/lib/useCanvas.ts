import { useCallback, useEffect, useRef, useState } from 'react'
import { widgetSchema, type Widget } from '../../shared/widgets.ts'
import type { Breakpoint, Rect } from '../../shared/layout.ts'
import type { LayoutChange } from '../../shared/intent.ts'
import { addItem, changeLayout, moveItem, sameLayouts } from './items.ts'
import type { AnyItem, CanvasItem, CanvasStore } from './types.ts'

/**
 * Tuval durumu. Değişiklik önce ekranda görünür, sonra kaydedilir;
 * kayıt başarısız olursa depodaki gerçek duruma dönülür.
 */
export function useCanvas(store: CanvasStore, onError: (message: string) => void) {
  const [items, setItems] = useState<AnyItem[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const latest = useRef<AnyItem[]>([])
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const show = useCallback((next: AnyItem[]) => {
    latest.current = next
    setItems(next)
  }, [])

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      show(await store.list())
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [store, show])

  useEffect(() => { void load() }, [load])

  /** Yazmalar sırayla yapılır; eski bir değer yenisinin üzerine yazamaz. */
  const persist = useCallback(
    (write: () => Promise<unknown>): Promise<boolean> => {
      const run = queue.current.then(write).then(
        () => true,
        async () => {
          onError('Değişiklik kaydedilemedi. Tuvalin son kayıtlı hâline döndüm.')
          try { show(await store.list()) } catch { setStatus('error') }
          return false
        },
      )
      queue.current = run
      return run
    },
    [onError, show, store],
  )

  const saveLayouts = useCallback(
    (before: AnyItem[], after: AnyItem[], skip?: string) =>
      Promise.all(
        after
          .filter((item) => item.id !== skip)
          .filter((item) => {
            const old = before.find((b) => b.id === item.id)
            return old && !sameLayouts(old.layouts, item.layouts)
          })
          .map((item) => store.update(item.id, { layouts: item.layouts })),
      ),
    [store],
  )

  const add = useCallback(
    async (widget: Widget, layout: LayoutChange | null) => {
      const id = crypto.randomUUID()
      const before = latest.current
      const after = addItem(before, id, widgetSchema.parse(widget), layout)
      show(after)
      const ok = await persist(async () => {
        await store.insert(after.find((i) => i.id === id) as CanvasItem)
        await saveLayouts(before, after, id)
      })
      return ok ? id : null
    },
    [persist, saveLayouts, show, store],
  )

  const update = useCallback(
    (id: string, widget: Widget, layout: LayoutChange | null = null) => {
      const valid = widgetSchema.parse(widget)
      const before = latest.current
      const changed = before.map((i) => (i.id === id ? ({ ...i, ...valid } as CanvasItem) : i))
      const after = layout ? changeLayout(changed, id, layout) : changed
      show(after)
      return persist(async () => {
        await store.update(id, { widget: valid })
        await saveLayouts(before, after)
      })
    },
    [persist, saveLayouts, show, store],
  )

  const place = useCallback(
    (id: string, bp: Breakpoint, rect: Rect) => {
      const before = latest.current
      const after = moveItem(before, id, bp, rect)
      show(after)
      return persist(() => saveLayouts(before, after))
    },
    [persist, saveLayouts, show],
  )

  const setPinned = useCallback(
    (id: string, pinned: boolean) => {
      show(latest.current.map((i) => (i.id === id ? { ...i, pinned } : i)))
      return persist(() => store.update(id, { pinned }))
    },
    [persist, show, store],
  )

  const remove = useCallback(
    (id: string) => {
      show(latest.current.filter((i) => i.id !== id))
      return persist(() => store.remove(id))
    },
    [persist, show, store],
  )

  return { items, status, reload: load, add, update, place, setPinned, remove }
}
