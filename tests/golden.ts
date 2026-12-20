import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Proposal } from '../shared/intent.ts'
import type { OwnedWidget } from '../server/plan.ts'

export interface GoldenCase {
  name: string
  prompt: string
  selectedId: string | null
  widgets: OwnedWidget[]
  /** Sahte sağlayıcının döndürdüğü sabit model yanıtı. */
  modelOutput: Record<string, unknown>
  /** Bu yanıttan çıkması gereken öneri. "*" rastgele üretilen kimliktir. */
  expected: Proposal
  /** Gerçek modelden beklenen en az alanlar: serbest metin dışarıda bırakılır. */
  live: Record<string, unknown>
}

// npm betikleri proje kökünden çalışır; jsdom altında import.meta.url dosya adresi değildir.
export const golden = JSON.parse(readFileSync(resolve('tests/golden.json'), 'utf8')) as { now: string; timeZone: string; cases: GoldenCase[] }
