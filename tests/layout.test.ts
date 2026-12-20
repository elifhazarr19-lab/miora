import { COLS, anchorRect, clampRect, findFreeSpot, overlaps, placeWithPush, type Placed } from '../shared/layout.ts'
import { addItem, changeLayout, rowToItem, splitLayouts } from '../src/lib/items.ts'
import type { AnyItem } from '../src/lib/types.ts'
import type { Widget } from '../shared/widgets.ts'

const note: Widget = { type: 'note', config: { title: 'Not', text: '' } }
const noOverlap = (items: AnyItem[]) =>
  (['lg', 'sm'] as const).every((bp) => items.every((a, i) => items.slice(i + 1).every((b) => !overlaps(a.layouts[bp], b.layouts[bp]))))

describe('yerleşim', () => {
  it('ilk boş yeri bulur', () => {
    expect(findFreeSpot([{ x: 0, y: 0, w: 3, h: 3 }], { w: 3, h: 3 }, 'lg')).toMatchObject({ x: 3, y: 0 })
  })
  it('kartı tuval içinde ve en küçük boyutun üstünde tutar', () => {
    expect(clampRect({ x: 99, y: -4, w: 1, h: 1 }, 'todo', 'lg')).toEqual({ x: COLS.lg - 3, y: 0, w: 3, h: 4 })
  })
  it('sağ üst köşeyi hesaplar', () => {
    expect(anchorRect({ x: 0, y: 5, w: 3, h: 5 }, 'top-right', [], 'lg')).toMatchObject({ x: 9, y: 0 })
  })
  it('komşuları iter, sabitlenmiş karta dokunmaz', () => {
    const items: Placed[] = [
      { id: 'a', rect: { x: 0, y: 9, w: 3, h: 3 }, pinned: false },
      { id: 'b', rect: { x: 0, y: 0, w: 3, h: 3 }, pinned: false },
      { id: 'p', rect: { x: 3, y: 0, w: 3, h: 3 }, pinned: true },
    ]
    const next = placeWithPush(items, 'a', { x: 0, y: 0, w: 3, h: 3 })
    expect(next.get('a')).toMatchObject({ x: 0, y: 0 })
    expect(next.get('b')).toMatchObject({ y: 3 })
    expect(next.has('p')).toBe(false)
    expect(placeWithPush(items, 'a', { x: 3, y: 0, w: 3, h: 3 }).get('a')).toMatchObject({ x: 3, y: 3 })
  })
  it('ekleme, büyütme ve köşeye taşıma hiçbir kartı üst üste bindirmez', () => {
    let items: AnyItem[] = []
    for (let i = 0; i < 9; i++) items = addItem(items, `id${i}`, note, null)
    items = changeLayout(items, 'id4', { corner: 'top-left', resize: 'larger' })
    expect(items.find((i) => i.id === 'id4')!.layouts.lg).toEqual({ x: 0, y: 0, w: 5, h: 7 })
    expect(noOverlap(items)).toBe(true)
  })
  it('kayıt satırına gidip aynen geri döner', () => {
    const item = addItem([], 'x', note, null)[0]!
    expect(rowToItem({ id: 'x', pinned: false, ...note, ...splitLayouts(item.layouts) })).toEqual(item)
  })
  it('bozuk kaydı çökmeden işaretler', () => {
    expect(rowToItem({ id: 'x', pinned: false, type: 'html', config: null, position: null, size: 7 })).toMatchObject({ type: 'broken' })
  })
})
