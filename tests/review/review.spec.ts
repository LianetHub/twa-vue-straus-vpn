import { expect, test } from '@playwright/test'

for (const width of [320, 375, 430]) {
  test(`static review works without API at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const apiCalls: string[] = []
    const externalCalls: string[] = []
    const errors: string[] = []
    page.on('request', req => {
      if (req.url().includes('/api/')) apiCalls.push(req.url())
      if (!req.url().startsWith('http://127.0.0.1:5189')) externalCalls.push(req.url())
    })
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    await expect(page.locator('.preloader')).toBeVisible()
    await expect(page.locator('.preloader')).toHaveCount(0)
    await expect(page.getByText(/Демонстрационные данные|Тестовый пользователь/)).toHaveCount(0)
    const update = page.getByRole('button', { name: 'Обновить данные', exact: true })
    const plans = page.getByRole('link', { name: 'Посмотреть тарифы', exact: true })
    expect((await plans.boundingBox())!.y).toBeGreaterThan((await update.boundingBox())!.y)
    const buttonWidth = (await update.boundingBox())!.width
    const connectWidth = (await page.getByRole('link', { name: 'Открыть VPN-ключ' }).boundingBox())!.width
    expect(Math.abs(buttonWidth - connectWidth)).toBeLessThan(1)
    await update.click()
    await expect(update).toBeDisabled()
    await expect(update).toBeEnabled()
    await page.screenshot({ path: `_local/test-results/review/review-home-${width}.png` })

    const balance = page.getByRole('link', { name: 'Пополнить баланс', exact: true })
    await expect(page.locator('.balance-value')).toHaveText('100')
    const balanceBox = (await balance.boundingBox())!
    const logoBox = (await page.locator('header .wordmark').boundingBox())!
    expect(balanceBox.x + balanceBox.width).toBeLessThan(logoBox.x)
    await balance.click()
    await expect(page.getByRole('heading', { name: 'Пополнение баланса', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '250 ⭐', exact: true }).click()
    await expect(page.getByLabel('Своя сумма')).toHaveValue('250')
    await page.getByLabel('Своя сумма').fill('0')
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Укажите целое число звёзд больше нуля')
    await page.getByLabel('Своя сумма').fill('350')
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await expect(page.getByRole('dialog').getByText('350 ⭐', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText('Сумма пополнения', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText(/версии для просмотра|оплата отключена|счёт не создаётся/)).toHaveCount(0)
    await page.getByRole('dialog').getByRole('button', { name: 'Пополнить через Telegram Stars', exact: true }).click()
    await expect(page.getByText('Пополнение баланса пока недоступно', { exact: true })).toBeVisible()
    await expect(page.locator('.balance-value')).toHaveText('100')
    await page.screenshot({ path: `_local/test-results/review/review-topup-${width}.png` })
    await page.locator('main').evaluate(el => el.scrollTo(0, el.scrollHeight))
    expect((await balance.boundingBox())!.y).toBe(balanceBox.y)
    expect(await page.locator('header').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.getByRole('link', { name: 'На главную', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('navigation').getByRole('link', { name: 'Тарифы', exact: true }).click()
    await expect(page.getByText('99 ⭐', { exact: true })).toBeVisible()
    const indicator = page.locator('.currency-indicator')
    const before = (await indicator.boundingBox())!.x
    await page.getByRole('button', { name: 'USDT', exact: true }).click()
    await expect(page.getByText('1.5 USDT', { exact: true })).toBeVisible()
    await expect.poll(async () => (await indicator.boundingBox())!.x).toBeGreaterThan(before + 50)
    for (const price of ['4 USDT', '7 USDT', '12 USDT']) await expect(page.getByText(price, { exact: true })).toBeVisible()
    await page.screenshot({ path: `_local/test-results/review/review-tariffs-${width}.png` })
    await page.getByRole('button', { name: 'Купить в боте', exact: true }).nth(2).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Оплата подписки на 6 месяцев', exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText('7 USDT', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText('Сумма к оплате', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText(/версии для просмотра|оплата отключена|счёт не создаётся/)).toHaveCount(0)
    await page.screenshot({ path: `_local/test-results/review/review-checkout-usdt-${width}.png` })
    await page.getByRole('dialog').getByRole('button', { name: 'Оплатить через CryptoBot', exact: true }).click()
    await page.getByRole('button', { name: 'Telegram Stars', exact: true }).click()
    await page.getByRole('button', { name: 'Купить в боте', exact: true }).first().click()
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Оплата подписки на 1 месяц', exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText('99 Telegram Stars', { exact: true })).toBeVisible()
    await page.screenshot({ path: `_local/test-results/review/review-checkout-stars-${width}.png` })
    await page.getByRole('dialog').getByRole('button', { name: 'Купить в боте', exact: true }).click()
    expect(context.pages()).toHaveLength(1)

    await page.getByRole('navigation').getByRole('link', { name: 'Профиль', exact: true }).click()
    await page.getByRole('button', { name: 'Скопировать', exact: true }).click()
    const copiedKey = await page.evaluate(() => navigator.clipboard.readText())
    expect(copiedKey).toMatch(/^vmess:\/\//)
    expect(JSON.parse(Buffer.from(copiedKey.slice(8), 'base64').toString()).add).toBe('preview.invalid')
    await page.getByText('Как подключить VPN', { exact: true }).click()
    await expect(page.getByText(/Вставить из буфера обмена/)).toBeVisible()
    await page.getByRole('button', { name: 'Открыть бот', exact: true }).click()
    expect(context.pages()).toHaveLength(1)
    await page.getByRole('navigation').getByRole('link', { name: 'Партнёрам', exact: true }).click()
    await page.getByRole('button', { name: 'Скопировать ссылку', exact: true }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('ref_visual_preview')
    await page.screenshot({ path: `_local/test-results/review/review-referrals-${width}.png` })
    expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(page.locator('.preloader')).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.preloader')).toBeVisible()
    await expect(page.locator('.preloader')).toHaveCount(0)
    expect(apiCalls).toEqual([])
    expect(externalCalls).toEqual([])
    expect(errors).toEqual([])
  })
}

test('static review serves 404 on a direct nested URL and logo returns home', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/missing/nested-page')
  await expect(page.getByRole('heading', { name: 'Страница не найдена', exact: true })).toBeVisible()
  await expect(page.locator('.preloader')).toHaveCount(0)
  expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.screenshot({ path: '_local/test-results/review/not-found-320.png' })
  await page.getByRole('link', { name: 'На главную', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('navigation').getByRole('link', { name: 'Тарифы', exact: true }).click()
  await page.getByRole('link', { name: 'STRAUS VPN — на главную', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.preloader')).toHaveCount(0)
})

test('persistent loader is inspectable and reduced motion stops it', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.goto('/?preloader=1')
  await expect(page.locator('.running-ostrich')).toHaveClass(/ready/)
  await page.clock.runFor(10000)
  await expect(page.locator('.preloader')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await page.locator('.running-sheet').evaluate(el => getComputedStyle(el).animationName)).toBe('none')
  await expect(page.locator('.dust')).toBeHidden()
})

test('original leg poses use integer offsets and the wave stays clear of the caption', async ({ page }) => {
  await page.goto('/?preloader=1')
  await expect(page.locator('.running-ostrich')).toHaveClass(/ready/)
  await expect(page.locator('.runner-rig, .runner-leg, .runner-body-layer')).toHaveCount(0)
  for (const width of [320, 375, 430]) {
    await page.setViewportSize({ width, height: 568 })
    for (const inset of [0, 34]) {
      await page.evaluate(inset => document.documentElement.style.setProperty('--inset-bottom', inset + 'px'), inset)
      await expect(page.locator('.sprite-window')).toBeVisible()
      await expect.poll(async () => {
        const available = (await page.locator('.running-ostrich').boundingBox())!
        const actual = (await page.locator('.sprite-window').boundingBox())!
        return actual.width === Math.floor(Math.min(available.width, available.height, 360))
      }).toBe(true)
      const cell = (await page.locator('.sprite-window').boundingBox())!
      expect(cell.width).toBe(cell.height)
      expect(Number.isInteger(cell.width)).toBe(true)
      expect(cell.width).toBeLessThanOrEqual(360)
      const poses = await page.locator('.running-sheet').evaluate(el => {
        const animation = el.getAnimations()[0]!
        animation.pause()
        return Array.from({ length: 12 }, (_, frame) => {
          animation.currentTime = frame * 500 / 12 + 1
          const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
          return [matrix.m41, matrix.m42]
        })
      })
      poses.forEach(([x, y], frame) => {
        expect(x).toBe(-(frame % 4) * cell.width || 0)
        expect(y).toBe(-Math.floor(frame / 4) * cell.height || 0)
      })
      const track = (await page.locator('.sand-track').boundingBox())!
      const caption = (await page.locator('.loading-label').boundingBox())!
      const deepestWaveEdge = track.y + track.height * 28 / 96
      const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
      expect(caption.y - deepestWaveEdge).toBeGreaterThanOrEqual(rem)
      expect(caption.y + caption.height).toBeLessThanOrEqual(568 - inset)
    }
  }
})

test('body colours are stable while original lower legs keep their pixels in all twelve poses', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/?preloader=1')
  await expect(page.locator('.running-ostrich')).toHaveClass(/ready/)
  await page.waitForLoadState('networkidle')
  // First compare the actual responsive rendering, including its GPU layers.
  const liveCell = (await page.locator('.sprite-window').boundingBox())!
  const liveClip = { x: liveCell.x, y: liveCell.y, width: liveCell.width, height: Math.floor(liveCell.height * 224 / 360) }
  let liveReference: Buffer | undefined
  for (let frame = 0; frame < 12; frame++) {
    await page.locator('.running-sheet').evaluate((el, frame) => {
      const animation = el.getAnimations()[0]!
      animation.pause(); animation.currentTime = frame * 500 / 12 + 1
    }, frame)
    const pixels = await page.screenshot({ clip: liveClip })
    if (liveReference) expect(pixels.equals(liveReference), `responsive body changed in pose ${frame + 1}`).toBe(true)
    else liveReference = pixels
  }
  // Pixel-level source comparison at 1:1, with a whole-pixel origin. The normal
  // responsive presentation is covered by the viewport test above.
  await page.addStyleTag({ content: '.dust, .sand-grains, .foot-shadow { visibility: hidden !important; } .mascot .running-ostrich { position: fixed; left: 0; top: 200px; width: 360px !important; height: 360px; max-height: none !important; flex: none; }' })
  await expect.poll(async () => (await page.locator('.sprite-window').boundingBox())!.width).toBe(360)
  const sheet = page.locator('.running-sheet')
  const cell = (await page.locator('.sprite-window').boundingBox())!
  expect(cell.width).toBe(360)
  const upper = { x: cell.x, y: cell.y, width: 360, height: 224 }
  const lower = { x: cell.x, y: cell.y + 270, width: 360, height: 90 }
  let referenceBody: Buffer | undefined
  for (let frame = 0; frame < 12; frame++) {
    await sheet.evaluate((el, frame) => {
      const animation = el.getAnimations()[0]!
      animation.pause()
      animation.currentTime = frame * 500 / 12 + 1
    }, frame)
    const body = await page.screenshot({ clip: upper })
    if (referenceBody) expect(body.equals(referenceBody), `body changed in pose ${frame + 1}`).toBe(true)
    else referenceBody = body
    const maskedLegs = await page.screenshot({ clip: lower })
    await sheet.evaluate(el => { el.style.maskImage = 'none' })
    const originalLegs = await page.screenshot({ clip: lower })
    expect(maskedLegs.equals(originalLegs), `lower legs changed in pose ${frame + 1}`).toBe(true)
    await sheet.evaluate(el => el.style.removeProperty('mask-image'))
  }
})

