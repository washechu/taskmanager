import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { safeNextPath } from '@/lib/authRedirect'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getClaims проверяет JWT и обычно не делает отдельный запрос
  // к Auth API на каждое открытие mini app.
  const { data: claimsData } = await supabase.auth.getClaims()
  const user = claimsData?.claims

  const pathname = request.nextUrl.pathname
  const isLoginPage = pathname.startsWith('/login')
  // /auth/* — flow восстановления пароля и т.п. Допуск и анонимам
  // (приходят по ссылке из письма), и залогиненным (recovery-сессия
  // установлена supabase-js'ом, дальше выбирают новый пароль).
  const isAuthFlow = pathname.startsWith('/auth')
  const isApiRoute = pathname.startsWith('/api')

  if (!user && !isLoginPage && !isAuthFlow && !isApiRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(url)
  }

  if (user && isLoginPage) {
    const url = request.nextUrl.clone()
    const destination = safeNextPath(request.nextUrl.searchParams.get('next'))
    const [pathname, query = ''] = destination.split('?')
    url.pathname = pathname
    url.search = query ? `?${query}` : ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
