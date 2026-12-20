import type { Widget } from '../../shared/widgets.ts'
import type { Layouts } from '../../shared/layout.ts'
import type { IntentRequest, Proposal } from '../../shared/intent.ts'

interface Placement { id: string; layouts: Layouts; pinned: boolean }
export type CanvasItem = Placement & Widget
/** Şemaya uymayan bir kayıt: sayfayı düşürmez, yalnızca kendi kartında hata gösterir. */
export type BrokenItem = Placement & { type: 'broken'; config: null }
export type AnyItem = CanvasItem | BrokenItem

export interface CanvasStore {
  list(): Promise<AnyItem[]>
  insert(item: CanvasItem): Promise<void>
  update(id: string, patch: Partial<Placement> & { widget?: Widget }): Promise<void>
  remove(id: string): Promise<void>
}

export type IntentClient = (request: IntentRequest, signal: AbortSignal) => Promise<Proposal>

export interface Account { id: string; email: string; name: string }
