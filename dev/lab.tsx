/**
 * TASARIM LABORATUVARI: yalnızca `npm run dev` ile açılır, canlı derlemeye girmez.
 * Veri bellektedir ve yanıtlar sabittir; gerçek AI veya kayıt DEĞİLDİR.
 * /dev/lab.html?dolu=1 örnek kartlarla açar.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/wght.css'
import '@fontsource-variable/newsreader/wght-italic.css'
import '@fontsource-variable/manrope/wght.css'
import '../src/styles/app.css'
import { Workspace } from '../src/Workspace.tsx'
import { IntentError } from '../src/lib/intentClient.ts'
import { addItem, rowToItem } from '../src/lib/items.ts'
import type { AnyItem, CanvasItem, CanvasStore, IntentClient } from '../src/lib/types.ts'
import type { Widget } from '../shared/widgets.ts'

const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const samples: Record<string, Widget> = {
  countdown: { type: 'countdown', config: { title: 'Final sınavı', target: days(26.3), startedAt: days(-12), showProgress: true } },
  todo: { type: 'todo', config: { title: 'Bugün', items: [{ id: '1', text: 'Test raporunu bitir', done: true }, { id: '2', text: 'Ayrık matematik ödevini gözden geçir', done: false }, { id: '3', text: 'Markete uğra', done: false }] } },
  note: { type: 'note', config: { title: 'Aklımda kalsın', text: 'Sunumda önce boş tuvali göster.\nSonra tek bir cümleyle geri sayımı kur.\n\nSoru gelirse RLS örneğini aç.' } },
  pomodoro: { type: 'pomodoro', config: { title: 'Derin çalışma', focusMinutes: 25, breakMinutes: 5 } },
  clock: { type: 'clock', config: { title: 'Saat', timeZone: 'Europe/Istanbul', showSeconds: false } },
  link: { type: 'link', config: { title: 'Ders deposu', url: 'https://github.com/', description: 'Ödev kaynakları ve teslim notları' } },
  progress: { type: 'progress', config: { title: 'Kitap', current: 184, target: 320, unit: 'sayfa' } },
}

const params = new URLSearchParams(location.search)
let items: AnyItem[] = []
if (params.has('dolu')) for (const w of Object.values(samples)) items = addItem(items, crypto.randomUUID(), w, null)
if (params.has('bozuk')) items.push(rowToItem({ id: crypto.randomUUID(), type: 'html', config: '<script>', position: { lg: { x: 0, y: 12 }, sm: { x: 0, y: 40 } }, size: { lg: { w: 3, h: 3 }, sm: { w: 4, h: 3 } }, pinned: false })!)

const check = () => { if (params.has('kayithatasi')) throw new Error('lab') }
const store: CanvasStore = {
  async list() {
    if (params.has('yukleniyor')) await new Promise(() => {})
    if (params.has('yuklemehatasi')) throw new Error('lab')
    return items
  },
  async insert(item) { check(); items = [...items, item] },
  async update(id, { widget, ...patch }) { check(); items = items.map((i) => (i.id === id ? ({ ...i, ...patch, ...widget } as CanvasItem) : i)) },
  async remove(id) { check(); items = items.filter((i) => i.id !== id) },
}

const intent: IntentClient = async ({ prompt, selectedId }) => {
  await new Promise((r) => setTimeout(r, 900))
  const p = prompt.toLocaleLowerCase('tr-TR')
  if (p.includes('hata')) throw new IntentError('invalid_output')
  const target = items.find((i): i is CanvasItem => i.type !== 'broken' && (i.id === selectedId || p.includes(i.config.title.toLocaleLowerCase('tr-TR'))))
  if (p.includes('hangisi')) return { action: 'clarify', message: 'Birden fazla kart buldum. Hangisini kastediyorsun?', candidateIds: items.slice(0, 3).map((i) => i.id) }
  if (p.includes('platform')) return { action: 'unsupported', message: 'Bir sosyal medya platformu kuramam. Sana not, liste, geri sayım, pomodoro, saat, bağlantı ya da ilerleme kartı hazırlayabilirim.' }
  if (p.includes('sil') && target) return { action: 'delete', message: `“${target.config.title}” kartını kaldıracağım.`, targetId: target.id }
  if (target && (p.includes('büyüt') || p.includes('köşe'))) {
    return { action: 'update', message: `“${target.config.title}” kartının yerini ve boyutunu değiştireceğim.`, targetId: target.id, widget: { type: target.type, config: target.config } as Widget, layout: { corner: p.includes('köşe') ? 'top-right' : null, resize: p.includes('büyüt') ? 'larger' : null } }
  }
  if (target) return { action: 'update', message: 'Başlığı değiştirdim, gerisi aynı.', targetId: target.id, widget: { type: target.type, config: { ...target.config, title: 'Yeni başlık' } } as Widget, layout: null }
  const type = p.includes('final') || p.includes('geri') ? 'countdown' : p.includes('pomodoro') ? 'pomodoro' : p.includes('kitap') ? 'progress' : p.includes('saat') ? 'clock' : p.includes('bağlantı') ? 'link' : p.includes('yapacak') ? 'todo' : 'note'
  return { action: 'create', message: 'Bunu senin için hazırladım.', widget: samples[type]!, layout: null }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Workspace account={{ id: 'lab', email: 'lab@ornek.test', name: 'Deniz' }} store={store} intent={intent} onSignOut={async () => location.reload()} /></StrictMode>,
)
