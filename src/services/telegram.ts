/**
 * Telegram Mini App. Вне клиента методы SDK не вызываются.
 * initData живёт только в памяти модуля и не пишется в localStorage.
 * MainButton не подключаем: жёлтые кнопки интерфейса уже закрывают оплату
 * и подтверждение, вторая кнопка Telegram села бы на нижние вкладки.
 */

import {
  backButton,
  init,
  initData,
  isTMA,
  miniApp,
  openLink as openExternalLink,
  openTelegramLink,
  retrieveRawInitData,
  viewport,
} from '@telegram-apps/sdk'

const FALLBACK_BG = '#fbfcf7'
const FALLBACK_SURFACE = '#ffffff'

let rawInitData = ''
let launchFirstName: string | null = null
let insideTelegram = false
let backHandler: (() => void) | null = null
let backBound = false

export function getInitData(): string {
  return rawInitData
}

/** Имя из launch data. Только подпись, пока свой профиль не пришёл. */
export function getLaunchFirstName(): string | null {
  return launchFirstName
}

function safe(fn: () => void): void {
  try {
    fn()
  } catch {
    // Ошибка SDK не роняет Vue.
  }
}

function hasTelegramContext(): boolean {
  try {
    if (isTMA()) return true
  } catch {
    // Дальше проверяем саму строку initData.
  }

  try {
    const raw = retrieveRawInitData()
    return typeof raw === 'string' && raw.length > 0
  } catch {
    return false
  }
}

function captureInitData(): void {
  try {
    const raw = retrieveRawInitData()
    if (typeof raw === 'string' && raw.length > 0) rawInitData = raw
  } catch {
    // Пустая строка: заголовок Authorization не ставим.
  }
}

function readToken(name: string, fallback: string): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    if (/^#[0-9a-fA-F]{6}$/.test(value)) return value
  } catch {
    // Токен ещё не записан в :root — берём тот же цвет из этапа 2.
  }
  return fallback
}

function applyChromeColors(): void {
  const bg = readToken('--color-bg', FALLBACK_BG)
  const surface = readToken('--color-surface', FALLBACK_SURFACE)

  safe(() => {
    if (!miniApp.setHeaderColor.isAvailable()) return
    if (miniApp.setHeaderColor.supports.rgb()) miniApp.setHeaderColor(bg)
    else miniApp.setHeaderColor('bg_color')
  })

  safe(() => {
    if (!miniApp.setBackgroundColor.isAvailable()) return
    try {
      miniApp.setBackgroundColor(bg)
    } catch {
      miniApp.setBackgroundColor('bg_color')
    }
  })

  safe(() => {
    if (!miniApp.setBottomBarColor.isAvailable()) return
    miniApp.setBottomBarColor(surface)
  })
}

async function openViewport(): Promise<void> {
  try {
    if (viewport.mount.isAvailable()) await viewport.mount()
  } catch {
    // expand ниже пробуем отдельно: часть клиентов не требует mount.
  }

  safe(() => {
    viewport.bindCssVars.ifAvailable()
  })

  safe(() => {
    if (viewport.expand.isAvailable()) viewport.expand()
  })
}

function ensureBackButton(): void {
  safe(() => {
    backButton.mount.ifAvailable()
    if (backBound) return
    const [bound] = backButton.onClick.ifAvailable(() => {
      backHandler?.()
    })
    if (bound) backBound = true
  })
}

export function bindBackButton(onBack: () => void): void {
  backHandler = onBack
  if (!insideTelegram) return
  ensureBackButton()
}

export function setBackButtonVisible(visible: boolean): void {
  if (!insideTelegram) return
  ensureBackButton()
  safe(() => {
    if (visible) backButton.show.ifAvailable()
    else backButton.hide.ifAvailable()
  })
}

function rememberLaunchName(): void {
  try {
    initData.restore()
    const firstName = initData.user()?.first_name
    launchFirstName = typeof firstName === 'string' && firstName !== '' ? firstName : null
  } catch {
    launchFirstName = null
  }
}

export function initTelegram(): void {
  if (!hasTelegramContext()) return

  try {
    init()
    insideTelegram = true
  } catch {
    captureInitData()
    return
  }

  captureInitData()
  rememberLaunchName()

  safe(() => {
    miniApp.mountSync.ifAvailable()
  })
  applyChromeColors()
  safe(() => {
    miniApp.ready.ifAvailable()
  })
  void openViewport()
  ensureBackButton()
}

function isTelegramHost(url: URL): boolean {
  return url.hostname === 't.me' || url.hostname === 'telegram.me'
}

/** Платёжная ссылка. Вне Telegram остаётся window.open. */
export function openLink(url: string): void {
  if (insideTelegram) {
    try {
      const parsed = new URL(url, window.location.origin)
      if (isTelegramHost(parsed) && openTelegramLink.isAvailable()) {
        openTelegramLink(parsed)
        return
      }
      if (openExternalLink.isAvailable()) {
        openExternalLink(parsed)
        return
      }
    } catch {
      // Ниже запасной переход обычным окном.
    }
  }

  window.open(url, '_blank', 'noopener,noreferrer')
}
