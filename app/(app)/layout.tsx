export const dynamic = 'force-dynamic'

import { Navigation } from '@/components/ui/Navigation'
import { TagsProvider } from '@/lib/contexts/TagsContext'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <TagsProvider>
      <div className="app-shell flex flex-col md:flex-row">
        <Navigation />
        <main className="app-main flex-1 overflow-hidden">
          {children}
        </main>
      </div>
    </TagsProvider>
  )
}
