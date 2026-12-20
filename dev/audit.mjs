// Tasarım denetimi: laboratuvar sayfasını gerçek Chrome'da gezer, ekran görüntüsü alır ve taşmaları ölçer.
// Kullanım: npm run dev açıkken  node dev/audit.mjs <çıktı-klasörü>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? '.audit'
mkdirSync(out, { recursive: true })
const base = 'http://localhost:5173'
await fetch(base).catch(() => { console.error('Önce npm run dev çalıştır.'); process.exit(1) })
const browser = await chromium.launch({ channel: 'chrome' })
const ask = async (page, text) => { await page.fill('#command', text); await page.press('#command', 'Enter') }
const shots = [
  ['giris-1440', 1440, 900, '/'],
  ['kayit-390', 390, 844, '/', async (p) => { await p.getByRole('button', { name: 'Hesap aç' }).click() }],
  ['bos-1440', 1440, 900, '/dev/lab.html'],
  ['bos-390', 390, 844, '/dev/lab.html'],
  ['bos-1280', 1280, 720, '/dev/lab.html'],
  ['dolu-1440', 1440, 900, '/dev/lab.html?dolu=1'],
  ['dolu-1280', 1280, 800, '/dev/lab.html?dolu=1'],
  ['dolu-1024', 1024, 768, '/dev/lab.html?dolu=1&bozuk=1'],
  ['dolu-768', 768, 1024, '/dev/lab.html?dolu=1'],
  ['dolu-390', 390, 844, '/dev/lab.html?dolu=1'],
  ['dolu-360', 360, 740, '/dev/lab.html?dolu=1'],
  ['onizleme-1440', 1440, 900, '/dev/lab.html', async (p) => { await ask(p, 'final'); await p.getByText('Saklayayım mı?').waitFor() }],
  ['onizleme-360', 360, 740, '/dev/lab.html', async (p) => { await ask(p, 'yapacaklarım'); await p.getByText('Saklayayım mı?').waitFor() }],
  ['duzenleme-1280', 1280, 800, '/dev/lab.html?dolu=1', async (p) => { await ask(p, 'Kitap başlığını değiştir'); await p.getByText('Saklayayım mı?').waitFor() }],
  ['bekleme-1280', 1280, 720, '/dev/lab.html', async (p) => { await ask(p, 'final'); await p.waitForTimeout(400) }, 0],
  ['hata-390', 390, 844, '/dev/lab.html?dolu=1', async (p) => { await ask(p, 'hata ver'); await p.locator('.dock-error').waitFor() }],
  ['menu-1280', 1280, 800, '/dev/lab.html?dolu=1', async (p) => { await p.getByRole('button', { name: 'Kart seçenekleri' }).first().click() }],
  ['konum-390', 390, 844, '/dev/lab.html?dolu=1', async (p) => { await p.getByRole('button', { name: 'Kart seçenekleri' }).first().click(); await p.getByText('Konum ve boyut').click() }],
]
const run = async ([name, width, height, path, act, settle = 900]) => {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800, isMobile: width < 800, locale: 'tr-TR' })
  const page = await context.newPage()
  const problems = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 160)) })
  page.on('pageerror', (e) => problems.push(e.message))
  try {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    if (act) await act(page)
    await page.waitForTimeout(settle)
    await page.screenshot({ path: `${out}/${name}.png` })
    if (name.startsWith('dolu-') && width < 1300) { await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) }); await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}-tam.png` }) }
    const found = await page.evaluate(() => {
      const issues = []
      if (document.documentElement.scrollWidth > innerWidth) issues.push(`yatay taşma ${document.documentElement.scrollWidth}`)
      for (const b of document.querySelectorAll('.card-body, .sheet, .dialog')) {
        if (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) issues.push(`${b.closest('.card')?.className ?? b.className}: içerik ${b.scrollWidth}x${b.scrollHeight}, alan ${b.clientWidth}x${b.clientHeight}`)
        const r = b.getBoundingClientRect()
        if (b.matches('.sheet, .dialog') && (r.top < 0 || r.bottom > innerHeight + 1)) issues.push(`${b.className} ekran dışında`)
      }
      for (const el of document.querySelectorAll('.countdown *, .clock-time, .pomodoro *, .progress-row')) {
        const card = el.closest('.card').getBoundingClientRect(), r = el.getBoundingClientRect()
        if (r.right > card.right + 1 || r.bottom > card.bottom + 1) issues.push(`${el.className || el.tagName} karttan taşıyor`)
      }
      const cards = [...document.querySelectorAll('.react-grid-item')].map((e) => [e.querySelector('h2').textContent, e.getBoundingClientRect()])
      cards.forEach(([a, r], i) => cards.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) issues.push(`${a} ile ${b} üst üste`) }))
      return issues
    })
    return [name, [...found, ...problems]]
  } catch (e) {
    return [name, [`ÇALIŞMADI: ${e.message.slice(0, 200)}`]]
  } finally { await context.close() }
}
const only = process.argv[3]
const queue = shots.filter(([n]) => !only || n.includes(only))
const results = []
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) results.push(await run(queue.shift())) }))
for (const [name, issues] of results.sort()) console.log(issues.length ? `! ${name}\n    ${issues.join('\n    ')}` : `  ${name}: temiz`)
await browser.close()
