import type { ConfigOf, Widget, WidgetType } from '../../shared/widgets.ts'
import { Clock } from './Clock.tsx'
import { Countdown } from './Countdown.tsx'
import { Link } from './Link.tsx'
import { Note } from './Note.tsx'
import { Pomodoro } from './Pomodoro.tsx'
import { Progress } from './Progress.tsx'
import { Todo } from './Todo.tsx'

export interface WidgetProps<T extends WidgetType> {
  id: string
  config: ConfigOf<T>
  onChange: (config: ConfigOf<T>) => void
}

/** İzin verilen yedi bileşenin tamamı. AI başka bir şey çizdiremez. */
export function WidgetBody({ id, widget, onChange }: { id: string; widget: Widget; onChange: (widget: Widget) => void }) {
  switch (widget.type) {
    case 'note': return <Note id={id} config={widget.config} onChange={(config) => onChange({ type: 'note', config })} />
    case 'todo': return <Todo id={id} config={widget.config} onChange={(config) => onChange({ type: 'todo', config })} />
    case 'countdown': return <Countdown id={id} config={widget.config} onChange={(config) => onChange({ type: 'countdown', config })} />
    case 'pomodoro': return <Pomodoro id={id} config={widget.config} onChange={(config) => onChange({ type: 'pomodoro', config })} />
    case 'clock': return <Clock id={id} config={widget.config} onChange={(config) => onChange({ type: 'clock', config })} />
    case 'link': return <Link id={id} config={widget.config} onChange={(config) => onChange({ type: 'link', config })} />
    case 'progress': return <Progress id={id} config={widget.config} onChange={(config) => onChange({ type: 'progress', config })} />
  }
}
