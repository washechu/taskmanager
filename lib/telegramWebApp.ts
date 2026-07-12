export interface TelegramThemeParams {
  bg_color?: string
  secondary_bg_color?: string
  text_color?: string
  hint_color?: string
  link_color?: string
  button_color?: string
  button_text_color?: string
  bottom_bar_bg_color?: string
}

export interface TelegramBackButton {
  show(): TelegramBackButton
  hide(): TelegramBackButton
  onClick(callback: () => void): TelegramBackButton
  offClick(callback: () => void): TelegramBackButton
}

export interface TelegramWebApp {
  initData: string
  colorScheme?: 'light' | 'dark'
  themeParams?: TelegramThemeParams
  viewportStableHeight?: number
  ready(): void
  expand(): void
  BackButton?: TelegramBackButton
  onEvent?(event: 'themeChanged' | 'viewportChanged', callback: () => void): void
  offEvent?(event: 'themeChanged' | 'viewportChanged', callback: () => void): void
  setHeaderColor?(color: string): void
  setBackgroundColor?(color: string): void
  setBottomBarColor?(color: string): void
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null
  return window.Telegram?.WebApp ?? null
}
