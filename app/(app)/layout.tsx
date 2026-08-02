import { Suspense } from 'react'
import { Navigation } from '@/components/ui/Navigation'
import { TagsProvider } from '@/lib/contexts/TagsContext'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TagsProvider>
      <div className="app-shell flex flex-col md:flex-row">
        <Suspense fallback={null}>
          <Navigation />
        </Suspense>
        <Suspense fallback={<main className="app-main flex-1 overflow-hidden" />}>
          <main className="app-main flex-1 overflow-hidden">
            {children}
          </main>
        </Suspense>
      </div>
    </TagsProvider>
  )
}
