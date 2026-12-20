import { isSafeUrl, widgetSchema } from '../shared/widgets.ts'
import { proposalSchema } from '../shared/intent.ts'

const ok = (v: unknown) => widgetSchema.safeParse(v).success
const countdown = { title: 'Final', target: '2027-01-15T09:00:00+03:00', startedAt: '2026-12-20T09:00:00+03:00', showProgress: true }

describe('widget şeması', () => {
  it('yedi türü kabul eder', () => {
    const all = [
      { type: 'note', config: { title: 'Not', text: '' } },
      { type: 'todo', config: { title: 'Bugün', items: [] } },
      { type: 'countdown', config: countdown },
      { type: 'pomodoro', config: { title: 'P', focusMinutes: 25, breakMinutes: 5 } },
      { type: 'clock', config: { title: 'S', timeZone: 'Europe/Istanbul', showSeconds: false } },
      { type: 'link', config: { title: 'L', url: 'https://example.com', description: '' } },
      { type: 'progress', config: { title: 'K', current: 0, target: 10, unit: '' } },
    ]
    expect(all.map(ok)).toEqual(all.map(() => true))
  })
  it.each([
    ['bilinmeyen tür', { type: 'html', config: { title: 'x', html: '<b>' } }],
    ['fazladan alan', { type: 'note', config: { title: 'x', text: '', onclick: 'alert(1)' } }],
    ['boş başlık', { type: 'note', config: { title: '  ', text: '' } }],
    ['saat dilimsiz tarih', { type: 'countdown', config: { ...countdown, target: '2027-01-15T09:00:00' } }],
    ['ters tarihler', { type: 'countdown', config: { ...countdown, target: '2020-01-01T00:00:00Z' } }],
    ['hedefi aşan ilerleme', { type: 'progress', config: { title: 'x', current: 11, target: 10, unit: '' } }],
    ['sıfır hedef', { type: 'progress', config: { title: 'x', current: 0, target: 0, unit: '' } }],
    ['yinelenen görev kimliği', { type: 'todo', config: { title: 'x', items: [{ id: '1', text: 'a', done: false }, { id: '1', text: 'b', done: false }] } }],
    ['geçersiz saat dilimi', { type: 'clock', config: { title: 'x', timeZone: 'Mars/Base', showSeconds: true } }],
  ])('reddeder: %s', (_name, value) => expect(ok(value)).toBe(false))
  it('çalıştırılabilir adresleri reddeder', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'https://a:b@c.com', 'example.com']) expect(isSafeUrl(url)).toBe(false)
  })
  it('izin listesi dışındaki eylemi reddeder', () => {
    expect(proposalSchema.safeParse({ action: 'run', message: 'x', code: 'alert(1)' }).success).toBe(false)
  })
})
