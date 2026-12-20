import { useCallback, useEffect, useRef, useState } from 'react'
import { IntentError } from '../lib/intentClient.ts'
import type { IntentClient } from '../lib/types.ts'
import { MAX_PROMPT, type IntentRequest, type Proposal } from '../../shared/intent.ts'

export type CommandState =
  | { stage: 'idle' }
  | { stage: 'received' | 'analysing' | 'preparing'; prompt: string }
  | { stage: 'proposal' | 'saving'; prompt: string; proposal: Proposal }
  | { stage: 'saved'; text: string }
  | { stage: 'error'; prompt: string; text: string }

const normal = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[.!?\s]+$/g, '').trim()
const YES = new Set(['evet', 'sakla', 'olur', 'tamam', 'onayla', 'evet sakla', 'evet, sakla', 'evet sil', 'evet, sil'])
const NO = new Set(['hayır', 'vazgeç', 'istemiyorum', 'iptal', 'olmasın', 'hayır vazgeç', 'hayır, vazgeç'])

/** Onay bekleyen öneriye yazıyla verilen cevap. Belirsizse null: yeni istek sayılır. */
export function readAnswer(text: string): 'yes' | 'no' | null {
  const t = normal(text)
  return YES.has(t) ? 'yes' : NO.has(t) ? 'no' : null
}

/** Önizlemeden hemen önceki adımın göze görünmesi için en kısa süre. */
const PREPARING_MS = 240
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function useCommand(intent: IntentClient) {
  const [state, setState] = useState<CommandState>({ stage: 'idle' })
  const current = useRef(state)
  current.current = state
  const running = useRef<AbortController | null>(null)
  /** Cevap bekleyen soru veya onaylanmamış taslak. Hata olursa durur ki yeniden deneme bağlamı kaybetmesin. */
  const pending = useRef<IntentRequest['previous']>(null)

  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => {
    if (state.stage !== 'saved') return
    pending.current = null
    const timer = setTimeout(() => setState({ stage: 'idle' }), 2600)
    return () => clearTimeout(timer)
  }, [state])

  const send = useCallback(async (prompt: string, selectedId: string | null) => {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    const previous = pending.current
    setState({ stage: 'received', prompt })
    const analysing = setTimeout(() => { if (!controller.signal.aborted) setState({ stage: 'analysing', prompt }) }, 350)
    try {
      const proposal = await intent({ prompt, selectedId, previous, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, controller.signal)
      if (controller.signal.aborted) return
      clearTimeout(analysing)
      setState({ stage: 'preparing', prompt })
      await pause(PREPARING_MS)
      if (controller.signal.aborted) return
      // Soru birkaç turda netleşebilir: "Final sınavıma geri sayım" ilk cümlesi unutulmasın.
      const thread = previous && previous.prompt !== prompt ? `${previous.prompt}\n${prompt}`.slice(-MAX_PROMPT) : prompt
      pending.current = proposal.action === 'unsupported' ? null : { prompt: thread, proposal }
      setState({ stage: 'proposal', prompt, proposal })
    } catch (error) {
      if (controller.signal.aborted) return
      setState({ stage: 'error', prompt, text: error instanceof IntentError ? error.message : 'Beklenmeyen bir sorun çıktı. Yeniden dener misin?' })
    } finally {
      clearTimeout(analysing)
    }
  }, [intent])

  const cancel = useCallback(() => {
    if (current.current.stage === 'saving') return
    running.current?.abort()
    pending.current = null
    setState({ stage: 'idle' })
  }, [])

  return { state, setState, send, cancel }
}
