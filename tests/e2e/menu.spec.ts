/** Kart menüsünün davranışı: tetikleyicisini izler, yalnızca kullanıcı isteyince kapanır. */
import { expect, test, type Page } from '@playwright/test'

const trigger = (page: Page) => page.getByRole('article', { name: 'Yapılacaklar: Bugün' }).getByRole('button', { name: 'Kart seçenekleri' })
const menu = (page: Page) => page.getByRole('menu', { name: 'Kart seçenekleri' })
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

/** Menünün düğmeye göre yeri: hemen altında ve sağ kenarları hizalı. */
async function expectAttached(page: Page) {
  await expect.poll(async () => {
    const [b, m] = await Promise.all([trigger(page).boundingBox(), menu(page).boundingBox()])
    if (!b || !m) return 'menü yok'
    return { altında: Math.round(m.y - (b.y + b.height)), sağda: Math.round(m.x + m.width - (b.x + b.width)) }
  }).toEqual({ altında: 6, sağda: 0 })
}

/**
 * Kartların açılış animasyonu bitene kadar bekler. Beklenmezse Playwright hareketli düğmeye basamaz ve
 * yeniden denerken sayfayı kaydırır; test de kaydırılmış bir sayfadan başlar.
 */
async function openLab(page: Page) {
  await page.goto('/dev/lab.html?dolu=1')
  await expect(page.locator('.react-grid-item')).toHaveCount(7)
  await page.locator('.canvas-grid').evaluate((grid) => Promise.all(grid.getAnimations({ subtree: true })
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))))
}

async function openMenu(page: Page) {
  await openLab(page)
  await trigger(page).click()
  await expect(menu(page)).toBeVisible()
  await expectAttached(page)
}

test.describe('masaüstü', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('küçük kaydırmada açık kalır ve düğmesini izler', async ({ page }) => {
    await openMenu(page)
    const before = await scrollY(page)
    expect(before).toBe(0)
    await page.mouse.wheel(0, 60)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(before + 30)
    await expect(menu(page)).toBeVisible()
    await expectAttached(page)
    await page.getByRole('menuitem', { name: 'Yerine sabitle' }).click()
    await expect(page.getByLabel('Sabitlendi')).toBeVisible()
  })

  test('kaydırma sürerken açılınca da kapanmaz', async ({ page }) => {
    await openLab(page)
    // Kaydırma olayı tıklamadan sonraki karede gelir; arada bir görülen hatanın kesin hâli budur.
    await trigger(page).evaluate((button: HTMLElement) => { window.scrollBy(0, 40); button.click() })
    await expect.poll(() => scrollY(page)).toBe(40)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await expect(menu(page)).toBeVisible()
    await expectAttached(page)
  })

  test('pencere boyutu değişince düğmesini izler', async ({ page }) => {
    await openMenu(page)
    await page.setViewportSize({ width: 1120, height: 700 })
    await expect(menu(page)).toBeVisible()
    await expectAttached(page)
  })

  test('düğme ekrandan çıkınca boşta kalmaz, kapanır', async ({ page }) => {
    await openMenu(page)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(trigger(page)).not.toBeInViewport()
    await expect(menu(page)).toHaveCount(0)
  })

  test('dışarı tıklama ve düğmeye yeniden tıklama kapatır', async ({ page }) => {
    await openMenu(page)
    await page.getByRole('heading', { level: 1 }).click()
    await expect(menu(page)).toHaveCount(0)
    await trigger(page).click()
    await expect(menu(page)).toBeVisible()
    await trigger(page).click()
    await expect(menu(page)).toHaveCount(0)
  })

  test('başka bir kartın menüsü açılınca önceki kapanır', async ({ page }) => {
    await openMenu(page)
    await page.getByRole('article', { name: 'Not: Aklımda kalsın' }).getByRole('button', { name: 'Kart seçenekleri' }).click()
    await expect(page.getByRole('menu')).toHaveCount(1)
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('Escape kapatır ve odağı düğmeye döndürür', async ({ page }) => {
    await openMenu(page)
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)
    await expect(trigger(page)).toBeFocused()
  })

  test('odak menüde değilken de Escape kapatır', async ({ page }) => {
    await openMenu(page)
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)
    await expect(trigger(page)).toBeFocused()
  })

  test('oklar seçenekler arasında döner', async ({ page }) => {
    await openMenu(page)
    await expect(page.getByRole('menuitem', { name: 'Yazarak düzenle' })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByRole('menuitem', { name: 'Sil' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: 'Yazarak düzenle' })).toBeFocused()
  })
})

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('parmakla küçük kaydırma menüyü kapatmaz, dışarı dokunma kapatır', async ({ page }) => {
    await openMenu(page)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: string, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: y === undefined ? [] : [{ x: 60, y }] })
    await touch('touchStart', 620)
    for (let y = 600; y >= 540; y -= 10) await touch('touchMove', y)
    await touch('touchEnd')
    await expect.poll(() => scrollY(page)).toBeGreaterThan(20)
    await expect(menu(page)).toBeVisible()
    await expectAttached(page)
    await page.touchscreen.tap(60, 620)
    await expect(menu(page)).toHaveCount(0)
  })

  // Kart başlığı sürükleme alanıdır; tarayıcı orada dokunmayla click üretmez.
  test('başka bir kartın başlığına dokunmak kapatır', async ({ page }) => {
    await openMenu(page)
    await page.getByRole('heading', { name: 'Aklımda kalsın' }).tap()
    await expect(menu(page)).toHaveCount(0)
  })
})
