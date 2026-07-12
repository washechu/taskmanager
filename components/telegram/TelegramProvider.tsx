'use client'

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react'
import { getTelegramWebApp, type TelegramWebApp } from '@/lib/telegramWebApp'

interface TelegramContextValue {
  isTelegram: boolean
  initialized: boolean
  registerBackHandler: (handler: () => void) => () => void
}

const TelegramContext = createContext<TelegramContextValue>({
  isTelegram: false,
  initialized: false,
  registerBackHandler: () => () => {},
})

function applyTheme(webApp: TelegramWebApp | null) {
  const root = document.documentElement
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const dark = webApp?.initData ? webApp.colorScheme === 'dark' : systemDark
  root.classList.toggle('dark', dark)
  root.classList.toggle('telegram-mini-app', !!webApp?.initData)

  const theme = webApp?.themeParams
  if (!webApp?.initData || !theme) return
  try {
    if (theme.bg_color) webApp.setBackgroundColor?.(theme.bg_color)
    if (theme.secondary_bg_color) webApp.setHeaderColor?.(theme.secondary_bg_color)
    if (theme.bottom_bar_bg_color ?? theme.secondary_bg_color) {
      webApp.setBottomBarColor?.(theme.bottom_bar_bg_color ?? theme.secondary_bg_color!)
    }
  } catch {
    // CSS theme variables остаются fallback-ом для старых Telegram-клиентов.
  }
}

export function TelegramProvider({ children }: { children: ReactNode }) {
  const [isTelegram, setIsTelegram] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const webAppRef = useRef<TelegramWebApp | null>(null)
  const handlersRef = useRef<Array<{ id: symbol; handler: () => void }>>([])

  const syncBackButton = useCallback(() => {
    const button = webAppRef.current?.BackButton
    if (!button) return
    try {
      if (handlersRef.current.length > 0) button.show()
      else button.hide()
    } catch {
      // В каждой модалке всё равно есть своя кнопка ✕.
    }
  }, [])

  const registerBackHandler = useCallback((handler: () => void) => {
    const item = { id: Symbol('telegram-back'), handler }
    handlersRef.current.push(item)
    syncBackButton()
    return () => {
      handlersRef.current = handlersRef.current.filter(entry => entry.id !== item.id)
      syncBackButton()
    }
  }, [syncBackButton])

  useEffect(() => {
    const webApp = getTelegramWebApp()
    webAppRef.current = webApp
    const insideTelegram = !!webApp?.initData
    setIsTelegram(insideTelegram)
    setInitialized(true)

    const onTheme = () => applyTheme(webApp)
    const onViewport = () => {
      if (webApp?.viewportStableHeight) {
        document.documentElement.style.setProperty('--tg-app-stable-height', `${webApp.viewportStableHeight}px`)
      }
    }
    const onBack = () => {
      handlersRef.current[handlersRef.current.length - 1]?.handler()
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    applyTheme(webApp)
    onViewport()
    if (insideTelegram && webApp) {
      try {
        webApp.ready()
        webApp.expand()
        webApp.BackButton?.onClick(onBack)
        webApp.onEvent?.('themeChanged', onTheme)
        webApp.onEvent?.('viewportChanged', onViewport)
      } catch {
        // Приложение остаётся работоспособной PWA при неполном SDK bridge.
      }
      syncBackButton()
    } else {
      media.addEventListener('change', onTheme)
    }

    return () => {
      media.removeEventListener('change', onTheme)
      try {
        webApp?.BackButton?.offClick(onBack)
        webApp?.offEvent?.('themeChanged', onTheme)
        webApp?.offEvent?.('viewportChanged', onViewport)
        webApp?.BackButton?.hide()
      } catch {}
    }
  }, [syncBackButton])

  const value = useMemo(
    () => ({ isTelegram, initialized, registerBackHandler }),
    [isTelegram, initialized, registerBackHandler],
  )
  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>
}

export function useTelegram() {
  return useContext(TelegramContext)
}
