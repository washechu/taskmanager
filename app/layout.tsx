import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import './globals.css'
import { TelegramProvider } from '@/components/telegram/TelegramProvider'

export const metadata: Metadata = {
  title: 'Секретарь Галина',
  description: 'Персональный секретарь Никиты и Галочки',
  manifest: '/manifest.json',
  applicationName: 'Секретарь Галина',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Секретарь Галина',
  },
  icons: {
    icon: [
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  themeColor: '#3b82f6',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <Script
          src="https://telegram.org/js/telegram-web-app.js?62"
          strategy="beforeInteractive"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: 'window.Telegram?.WebApp?.ready();',
          }}
        />
      </head>
      <body><TelegramProvider>{children}</TelegramProvider></body>
    </html>
  )
}
