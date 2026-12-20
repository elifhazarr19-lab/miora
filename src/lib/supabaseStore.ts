import type { SupabaseClient } from '@supabase/supabase-js'
import { rowToItem, splitLayouts } from './items.ts'
import type { AnyItem, CanvasStore } from './types.ts'

/** Erişim sınırı burada değil, veritabanındaki RLS kurallarındadır. */
export function createSupabaseStore(db: SupabaseClient, userId: string): CanvasStore {
  return {
    async list() {
      const { data, error } = await db.from('widgets').select('id,type,config,position,size,pinned').order('created_at')
      if (error) throw error
      return data.map(rowToItem).filter((i): i is AnyItem => i !== null)
    },
    async insert(item) {
      const { error } = await db.from('widgets').insert({
        id: item.id, user_id: userId, type: item.type, config: item.config, pinned: item.pinned, ...splitLayouts(item.layouts),
      })
      if (error) throw error
    },
    async update(id, patch) {
      const { data, error } = await db
        .from('widgets')
        .update({
          ...(patch.widget && { type: patch.widget.type, config: patch.widget.config }),
          ...(patch.pinned !== undefined && { pinned: patch.pinned }),
          ...(patch.layouts && splitLayouts(patch.layouts)),
        })
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('Kart bulunamadı')
    },
    async remove(id) {
      const { error } = await db.from('widgets').delete().eq('id', id)
      if (error) throw error
    },
  }
}
