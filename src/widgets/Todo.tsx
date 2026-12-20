import { useState, type FormEvent } from 'react'
import type { WidgetProps } from './WidgetBody.tsx'

export function Todo({ config, onChange }: WidgetProps<'todo'>) {
  const [text, setText] = useState('')
  const { items } = config
  const done = items.filter((i) => i.done).length
  const full = items.length >= 50

  const add = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.trim()
    if (!clean || full) return
    onChange({ ...config, items: [...items, { id: crypto.randomUUID(), text: clean, done: false }] })
    setText('')
  }

  return (
    <div className="todo">
      <div className="todo-progress" role="progressbar" aria-label="Tamamlanan görevler" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} aria-valuetext={`${items.length} görevden ${done} tanesi tamam`}>
        {items.map((i) => <span key={i.id} data-done={i.done} />)}
      </div>
      <ul>
        {items.length === 0 && <li className="quiet">Liste boş. İlk görevi aşağıya yaz.</li>}
        {items.map((item) => (
          <li key={item.id} data-done={item.done}>
            <label>
              <input type="checkbox" checked={item.done}
                onChange={() => onChange({ ...config, items: items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) })} />
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="1" width="18" height="18" rx="5" /><path d="M5.500 10.500l3 3 6-7" pathLength={1} /></svg>
              <span>{item.text}</span>
            </label>
            <button type="button" className="row-remove" aria-label={`Görevi sil: ${item.text}`} onClick={() => onChange({ ...config, items: items.filter((i) => i.id !== item.id) })}>×</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <input aria-label="Yeni görev" placeholder={full ? 'Liste dolu (50 görev)' : 'Görev ekle'} disabled={full} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim() || full}>Ekle</button>
      </form>
    </div>
  )
}
