import { expect, test, type Page } from '@playwright/test'

const key = 'vmess://' + 'c3ludGhldGljLWtleQ=='.repeat(40)
const snapshot = {
  user: { id: 42, firstName: 'Проверка интерфейса', username: null }, clientFound: true,
  subscription: { status: 'unknown', endsAt: null, deviceLimit: 2, devicesConnected: null, vpnKey: key, keyState: 'available' },
  referrals: { link: 'https://t.me/Ctrausbot?start=ref_1001' },
}
const tariffs = [
  { id: '1m', title: '1 месяц', months: 1, priceStars: 99, priceUsdt: 1.5 },
  { id: '3m', title: '3 месяца', months: 3, priceStars: 249, priceUsdt: 4 },
  { id: '6m', title: '6 месяцев', months: 6, priceStars: 449, priceUsdt: 7 },
  { id: '12m', title: '12 месяцев', months: 12, priceStars: 790, priceUsdt: 12 },
]

async function fixture(page: Page) {
  let reads = 0
  await page.route('**/api/user/profile', async route => { reads++; await route.fulfill({ json: snapshot }) })
  await page.route('**/api/tariffs', route => route.fulfill({ json: tariffs }))
  return () => reads
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/tariffs', route => route.fulfill({ json: tariffs }))
})

test('startup exits to a retry screen when profile initialization times out', async ({ page }) => {
  await page.route('**/api/user/profile', () => {})
  await page.clock.install()
  await page.clock.pauseAt(new Date())
  await page.goto('/')
  await expect(page.locator('.preloader')).toBeVisible()
  await page.clock.runFor(15000)
  await expect(page.locator('.preloader')).toHaveClass(/is-leaving/)
  await page.clock.runFor(250)
  await expect(page.locator('.preloader')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Повторить', exact: true })).toBeVisible()
  await expect(page.getByText('Слабый интернет или нет сети', { exact: true })).toBeVisible()
})

test('startup waits for profile and prefetched tariffs, then reuses tariffs across tabs', async ({ page }) => {
  let releaseProfile!: () => void
  let releaseTariffs!: () => void
  const profileReady = new Promise<void>(resolve => { releaseProfile = resolve })
  const tariffsReady = new Promise<void>(resolve => { releaseTariffs = resolve })
  let tariffReads = 0
  await page.route('**/api/user/profile', async route => { await profileReady; await route.fulfill({ json: snapshot }) })
  await page.route('**/api/tariffs', async route => { tariffReads++; await tariffsReady; await route.fulfill({ json: tariffs }) })
  await page.clock.install()
  await page.clock.pauseAt(new Date())
  await page.goto('/')
  await expect(page.locator('.preloader')).toBeVisible()
  await page.clock.runFor(2000)
  await expect(page.locator('.preloader')).toHaveCount(1)
  await expect(page.locator('.preloader')).not.toHaveClass(/is-leaving/)
  await expect.poll(() => tariffReads).toBe(1)
  releaseProfile()
  await expect(page.locator('.home h1')).toHaveText('Ваш VPN')
  await expect(page.locator('.preloader')).not.toHaveClass(/is-leaving/)
  releaseTariffs()
  await expect(page.locator('.preloader')).toHaveClass(/is-leaving/)
  await page.clock.runFor(250)
  await expect(page.locator('.preloader')).toHaveCount(0)
  for (let visit = 0; visit < 2; visit++) {
    await page.getByRole('navigation').getByRole('link', { name: 'Тарифы', exact: true }).click()
    await expect(page.locator('.tariff')).toHaveCount(4)
    await expect(page.getByText('Загружаем данные…', { exact: true })).toHaveCount(0)
    await page.getByRole('navigation').getByRole('link', { name: 'Главная', exact: true }).click()
  }
  expect(tariffReads).toBe(1)
  await expect(page.locator('.gift-card')).not.toContainText('↗')
})

for (const width of [320, 375, 430, 1280]) {
  test(`four tabs and long key fit at ${width}px without claiming active subscription`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const reads = await fixture(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Ваш VPN', exact: true })).toBeVisible()
    await expect(page.locator('header')).not.toContainText(snapshot.user.firstName)
    for (const [tab, heading] of [['Тарифы', 'Тарифы'], ['Профиль', `Профиль — ${snapshot.user.firstName}`], ['Партнёрам', 'Партнёрам'], ['Главная', 'Ваш VPN']]) {
      await page.getByRole('navigation').getByRole('link', { name: tab, exact: true }).click()
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
    await expect(page.getByText('Подписка активна', { exact: true })).toHaveCount(0)
    await expect(page.getByText('устройств подключено', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Пополнить баланс' })).toHaveCount(0)
    await expect(page.locator('.balance')).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Подарить/ })).toHaveCount(1)
    expect(reads()).toBe(1)
    expect(errors).toEqual([])
    await page.screenshot({ path: `_local/test-results/browser/home-${width}.png` })
  })
}

test('USDT checkout sends only a catalogue selection and opens the returned invoice', async ({ page, context }) => {
  await fixture(page)
  await page.route('**/api/user/profile',route=>route.fulfill({json:{...snapshot,capabilities:{commerce:true,usdt:true,renewal:false}}}))
  const order={id:'a'.repeat(64),kind:'subscription',tariffId:'1m',method:'usdt',amount:1.5,currency:'USDT',status:'pending',invoiceUrl:'https://t.me/CryptoBot?start=fixture',giftUrl:null,createdAt:'2026-11-29T12:00:00Z'}
  const writes: Record<string,unknown>[]=[]
  await page.route('**/api/commerce',route=>{writes.push(route.request().postDataJSON());return route.fulfill({json:{order}})})
  await context.route('https://t.me/**', route => route.fulfill({ body: 'Test bot destination' }))
  await page.goto('/tariffs')
  await expect(page.getByRole('button', { name: 'Оплатить Telegram Stars' })).toHaveCount(4)
  await expect(page.getByText('99 ⭐', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'USDT', exact: true }).click()
  await expect(page.getByText('1.5 USDT', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Оплатить через CryptoBot' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(writes).toHaveLength(0)
  const popupPromise = context.waitForEvent('page')
  await page.getByRole('button',{name:'Оплатить через CryptoBot',exact:true}).last().click()
  await expect(page).toHaveURL(new RegExp('/orders/'+order.id+'$'))
  expect(writes[0]?.args).toEqual({kind:'subscription',tariffId:'1m',method:'usdt'})
  const popup = await popupPromise
  await expect(popup).toHaveURL(order.invoiceUrl)
  await popup.close()
  await page.bringToFront()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect.poll(()=>writes.filter(x=>x.action==='order.get').length).toBeGreaterThan(1)
  expect(writes.filter(x=>x.action==='order.create')).toHaveLength(1)
  await expect(page.getByText(/Оплата прошла|Оплачено|Успешная оплата/)).toHaveCount(0)
})

test('Stars checkout creates a personal invoice before opening the bot, without an extra order-page click', async ({ page, context }) => {
  await fixture(page)
  await page.route('**/api/user/profile', route => route.fulfill({json:{...snapshot,capabilities:{commerce:true,usdt:true}}}))
  const order={id:'c'.repeat(64),kind:'subscription',tariffId:'1m',method:'stars',amount:99,currency:'XTR',status:'pending',invoiceUrl:'https://t.me/Ctrausbot',giftUrl:null,createdAt:'2026-11-29T12:00:00Z'}
  const writes: Record<string,unknown>[]=[]
  await page.route('**/api/commerce',route=>{writes.push(route.request().postDataJSON());return route.fulfill({json:{order}})})
  await context.route('https://t.me/**',route=>route.fulfill({body:'Personal invoice chat'}))
  await page.goto('/tariffs')
  await page.getByRole('button',{name:'Оплатить Telegram Stars',exact:true}).first().click()
  const popupPromise=context.waitForEvent('page')
  await page.getByRole('dialog').getByRole('button',{name:'Оплатить Telegram Stars',exact:true}).click()
  const popup=await popupPromise
  await expect(popup).toHaveURL(order.invoiceUrl)
  expect(writes.filter(x=>x.action==='order.create')).toHaveLength(1)
  expect(writes[0]?.args).toEqual({kind:'subscription',tariffId:'1m',method:'stars'})
  await expect(page).toHaveURL(new RegExp('/orders/'+order.id+'$'))
  await popup.close()
})

test('profile hides empty payment history and shows it after an order appears', async ({ page }) => {
  let hasPayment = false
  const order = { id: 'b'.repeat(64), kind: 'subscription', tariffId: '1m', method: 'stars', amount: 99, currency: 'XTR', status: 'fulfilled', invoiceUrl: null, giftUrl: null, createdAt: '2026-11-29T12:00:00Z' }
  await page.route('**/api/user/profile', route => route.fulfill({ json: { ...snapshot, orders: hasPayment ? [order] : [] } }))
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: `Профиль — ${snapshot.user.firstName}`, exact: true })).toBeVisible()
  await expect(page.getByText('История платежей', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Платежей пока нет', { exact: true })).toHaveCount(0)
  hasPayment = true
  await page.getByRole('button', { name: 'Обновить данные', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'История платежей', exact: true })).toBeVisible()
  await expect(page.locator('.history-item')).toContainText('99 ⭐')
})

test('returning from bot starts a fresh read even if a pre-purchase request was still pending', async ({ page, context }) => {
  let reads = 0
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/user/profile', async route => {
    reads++
    const first = reads < 3
    if (reads === 2) await held
    await route.fulfill({ json: { ...snapshot, user: { ...snapshot.user, firstName: first ? 'До покупки' : 'После обновления' } } })
  })
  await page.route('**/api/tariffs', route => route.fulfill({ json: tariffs }))
  await context.route('https://t.me/**', route => route.fulfill({ body: 'Test bot destination' }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Обновить данные', exact: true }).click()
  await expect.poll(() => reads).toBe(2)
  await page.getByRole('navigation').getByRole('link', { name: 'Партнёрам', exact: true }).click()
  const popupPromise = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Открыть бонусы в боте' }).click()
  const popup = await popupPromise
  await expect(popup).toHaveURL('https://t.me/Ctrausbot')
  await popup.close()
  await page.bringToFront()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  release()
  await expect.poll(() => reads).toBe(3)
  expect(reads).toBe(3)
})

test('gift screen exists, disabled topup cannot charge, profile copies only its own key', async ({ page, context }) => {
  await fixture(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/gift')
  await expect(page.getByRole('heading',{name:'Подарить STRAUS VPN',exact:true})).toBeVisible()
  await page.goto('/topup')
  await expect(page.getByRole('heading', { name: 'Пополнение баланса', exact: true })).toBeVisible()
  await expect(page.getByText('Пополнение временно недоступно')).toBeVisible()
  await expect(page.getByRole('button',{name:'Пополнить через Telegram Stars',exact:true})).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Продолжить' })).toHaveCount(0)
  await expect(page.locator('.balance')).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Профиль', exact: true }).click()
  await page.getByRole('button', { name: 'Скопировать', exact: true }).click()
  await expect(page.getByText('Ключ скопирован', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key)
  await page.getByText('Как подключить VPN', { exact: true }).click()
  await expect(page.getByText(/Вставить из буфера обмена/)).toBeVisible()
  await expect(page.getByText('Инструкция появится после согласования')).toHaveCount(0)
  await expect(page.getByText('История платежей', { exact: true })).toHaveCount(0)
})

test('network failures expose retry, no mock fallback, and 401 removes a displayed key', async ({ page }) => {
  let rejected = false
  let failed = true
  await page.route('**/api/user/profile', route => route.fulfill(rejected
    ? { status: 401, json: { error: 'unauthorized' } }
    : failed ? { status: 502, json: { error: 'upstream' } } : { json: snapshot }))
  await page.goto('/profile')
  await expect(page.getByRole('button', { name: 'Повторить', exact: true })).toBeVisible()
  await expect(page.getByText('Демонстрационные данные')).toHaveCount(0)
  failed = false
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.getByText(key, { exact: true })).toBeVisible()
  rejected = true
  await page.getByRole('button', { name: 'Обновить данные', exact: true }).click()
  await expect(page.getByText(key, { exact: true })).toHaveCount(0)
  await expect(page.getByText(/Откройте приложение/)).toBeVisible()
})

test('missing client has bot onboarding, no fake inactive status or referral link', async ({ page }) => {
  await page.route('**/api/user/profile', route => route.fulfill({ json: {
    ...snapshot, clientFound: false,
    subscription: { ...snapshot.subscription, vpnKey: null, keyState: 'unverified' }, referrals: { link: null },
  } }))
  await page.goto('/')
  await expect(page.getByText(/Откройте бот и нажмите/)).toBeVisible()
  await expect(page.getByText('Подписка неактивна', { exact: true })).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Партнёрам', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Скопировать ссылку' })).toHaveCount(0)
})

test('preloader runs on every document launch, not tab navigation, even when its image fails', async ({ page }) => {
  await fixture(page)
  await page.route('**/straus-running-12.webp', route => route.abort())
  await page.goto('/')
  await expect(page.locator('.preloader')).toBeVisible()
  await expect(page.locator('.preloader')).toHaveCount(0, { timeout: 4000 })
  await page.getByRole('navigation').getByRole('link', { name: 'Профиль', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.locator('.preloader')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.preloader')).toBeVisible()
  await expect(page.locator('.preloader')).toHaveCount(0, { timeout: 4000 })
  await expect(page.getByRole('heading', { name: `Профиль — ${snapshot.user.firstName}`, exact: true })).toBeVisible()
  await expect(page.locator('.preloader')).toHaveCount(0)
})

test('running preloader shows twelve intact frames and waits at least 1500ms before fading', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await fixture(page)
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.goto('/')
  await expect(page.locator('.running-ostrich')).toHaveClass(/ready/)
  const leg = page.locator('.running-sheet')
  await expect(page.locator('.sprite-window')).toBeVisible()
  const transforms = await leg.evaluate(element => {
    const animation = element.getAnimations()[0]!
    animation.pause()
    return Array.from({ length: 12 }, (_, frame) => frame * 500 / 12 + 1).map(time => {
      animation.currentTime = time
      return getComputedStyle(element).transform
    })
  })
  expect(new Set(transforms).size).toBe(12)
  expect(await leg.evaluate(el => getComputedStyle(el).animationDuration)).toBe('0.5s')
  await expect(page.locator('.preloader .tagline')).toHaveCount(0)
  await expect(page.locator('.preloader .clouds')).toBeVisible()
  await expect(page.locator('.dust i')).toHaveCount(4)
  await expect(page.locator('.sand-grains i')).toHaveCount(18)
  await page.evaluate(() => {
    document.getAnimations().forEach(animation => { animation.pause(); animation.currentTime = 241 })
  })
  await page.screenshot({ path: '_local/test-results/browser/preloader-running.png' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await leg.evaluate(el => getComputedStyle(el).animationName)).toBe('none')
  await expect(page.locator('.dust')).toBeHidden()
  await page.clock.runFor(1499)
  await expect(page.locator('.preloader')).not.toHaveClass(/is-leaving/)
  await page.clock.runFor(1)
  await expect(page.locator('.preloader')).toHaveClass(/is-leaving/)
  await page.clock.runFor(249)
  await expect(page.locator('.preloader')).toHaveCount(1)
  await page.clock.runFor(1)
  await expect(page.locator('.preloader')).toHaveCount(0)
})

test('offline banner preserves account data and clears after reconnection', async ({ page, context }) => {
  await fixture(page)
  await page.goto('/profile')
  await expect(page.getByText(key, { exact: true })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByRole('status').filter({ hasText: 'Слабый интернет или нет сети' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Обновить', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Обновить', exact: true }).click()
  await expect(page.getByText(key, { exact: true })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('status').filter({ hasText: 'Слабый интернет или нет сети' })).toHaveCount(0)
})

test('UI kit modal closes with Escape, persistent modal does not, loading button blocks repeat clicks', async ({ page }) => {
  await fixture(page)
  await page.goto('/ui')
  await page.getByRole('button', { name: 'Открыть', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Не закрывать снаружи' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Отмена', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Загрузка', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ждём', exact: true })).toBeDisabled()
  await expect(page.getByText('Нажатий: 1', { exact: true })).toBeVisible()
})

test('mascot follows loading, error and retry states without blocking recovery', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  let held = new Promise<void>(resolve => { release = resolve })
  let failed = true
  await page.route('**/api/user/profile', async route => {
    await held
    await route.fulfill(failed ? { status: 502, json: { error: 'upstream' } } : { json: snapshot })
  })
  await page.goto('/profile')
  await expect(page.locator('.preloader')).toBeVisible()
  const waiting = page.locator('.state-mascot.waiting img')
  release()
  await expect(page.locator('.preloader')).toHaveCount(0, { timeout: 4000 })
  const sad = page.locator('.state-mascot.sad img')
  await expect(sad).toBeVisible()
  await sad.evaluate((image: HTMLImageElement) => image.decode())
  await expect(page.getByRole('alert')).toHaveText('Сервис временно недоступен')
  await expect(page.locator('.balance-skeleton')).toHaveCount(0)
  await expect(page.locator('.balance')).toHaveCount(0)
  for (const name of ['Главная', 'Тарифы', 'Партнёрам', 'Профиль']) {
    await page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Сервис временно недоступен')
    await expect(page.locator('main h1, main .brand-hero, main .currency-switch, main .tariff')).toHaveCount(0)
  }
  const content = (await page.locator('.page-content').boundingBox())!
  const mascot = (await page.locator('.state-mascot').boundingBox())!
  const retry = (await page.getByRole('button', { name: 'Повторить', exact: true }).boundingBox())!
  expect(Math.abs((mascot.y + retry.y + retry.height) / 2 - (content.y + content.height / 2))).toBeLessThan(3)
  await page.screenshot({ path: '_local/test-results/browser/state-error.png' })
  failed = false
  held = new Promise<void>(resolve => { release = resolve })
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(waiting).toBeVisible()
  await waiting.evaluate((image: HTMLImageElement) => image.decode())
  expect(await waiting.evaluate(el => getComputedStyle(el).animationName)).toBe('none')
  await page.screenshot({ path: '_local/test-results/browser/state-loading.png' })
  await expect(page.getByRole('button', { name: 'Повторить', exact: true })).toHaveCount(0)
  await expect(page.locator('.balance-skeleton')).toBeVisible()
  await expect(page.getByText('Загружаем данные…', { exact: true })).toBeVisible()
  release()
  await expect(page.getByText(key, { exact: true })).toBeVisible()
  await expect(page.locator('.state-mascot')).toHaveCount(0)
  await expect(page.locator('.balance-skeleton')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: `Профиль — ${snapshot.user.firstName}`, exact: true })).toBeVisible()
})

test('a loaded zero balance is shown while a missing balance is hidden', async ({ page }) => {
  await page.route('**/api/user/profile', route => route.fulfill({ json: { ...snapshot, balanceStars: 0 } }))
  await page.goto('/')
  await expect(page.locator('.balance-value')).toHaveText('0')
  await expect(page.getByRole('link', { name: 'Пополнить баланс', exact: true })).toBeVisible()
  await expect(page.locator('.balance-skeleton')).toHaveCount(0)
})

test('404 keeps the unknown URL and both home links navigate without reloading', async ({ page }) => {
  await fixture(page)
  await page.goto('/missing/nested-page?from=test')
  await expect(page.getByRole('heading', { name: 'Страница не найдена', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/missing\/nested-page\?from=test$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Страница не найдена', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'На главную', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.preloader')).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Профиль', exact: true }).click()
  await page.getByRole('link', { name: 'STRAUS VPN — на главную', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.preloader')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Ваш VPN', exact: true })).toBeVisible()
})

for (const status of [500, 401]) {
  test(`404 remains available when account API returns ${status}`, async ({ page }) => {
    await page.route('**/api/user/profile', route => route.fulfill({ status, json: { error: status === 401 ? 'unauthorized' : 'server' } }))
    await page.goto('/unknown-page')
    await expect(page.getByRole('heading', { name: 'Страница не найдена', exact: true })).toBeVisible()
    await expect(page.locator('.session, .state')).toHaveCount(0)
    await expect(page.locator('.balance')).toHaveCount(0)
    await page.getByRole('link', { name: 'STRAUS VPN — на главную', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: 'Страница не найдена', exact: true })).toHaveCount(0)
    await expect(page.getByText(status === 401 ? 'Откройте приложение заново из Telegram' : 'Сервис временно недоступен', { exact: true })).toBeVisible()
  })
}

test('tariff failure hides the page heading and controls, retry restores the catalogue', async ({ page }) => {
  await fixture(page)
  let failed = true
  await page.route('**/api/tariffs', route => route.fulfill(failed
    ? { status: 502, json: { error: 'upstream' } }
    : { json: tariffs }))
  await page.goto('/tariffs')
  await expect(page.getByRole('alert')).toHaveText('Сервис временно недоступен')
  await expect(page.locator('main h1, .currency-switch, .payment-note, .tariff')).toHaveCount(0)
  failed = false
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Тарифы', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Оплатить Telegram Stars', exact: true })).toHaveCount(4)
})
