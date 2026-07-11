import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { validateTelegramInitData } from '@/lib/telegramInitData'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type LegacyAssignee = 'nick' | 'galya'
type CookieToSet = { name: string; value: string; options: CookieOptions }

function json(body: Record<string, unknown>, status: number, cookies: CookieToSet[] = []) {
  const response = NextResponse.json(body, { status })
  response.headers.set('Cache-Control', 'private, no-store')
  cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
  return response
}

function emailFor(assignee: LegacyAssignee) {
  return assignee === 'nick'
    ? process.env.NEXT_PUBLIC_NICK_EMAIL
    : process.env.NEXT_PUBLIC_GALYA_EMAIL
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const botToken = process.env.TELEGRAM_BOT_TOKEN

  if (!supabaseUrl || !anonKey || !serviceRoleKey || !botToken) {
    return json({ ok: false, error: 'telegram_auth_not_configured' }, 503)
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 20_000) {
    return json({ ok: false, error: 'invalid_init_data' }, 413)
  }

  let initData: string
  try {
    const body = await request.json() as { initData?: unknown }
    if (typeof body.initData !== 'string') throw new Error('invalid body')
    initData = body.initData
  } catch {
    return json({ ok: false, error: 'invalid_request' }, 400)
  }

  const validation = validateTelegramInitData(initData, botToken)
  if (!validation.ok) {
    const expired = validation.reason === 'expired' || validation.reason === 'future'
    return json({ ok: false, error: expired ? 'init_data_expired' : 'invalid_init_data' }, 401)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: appUser, error: appUserError } = await admin
    .from('app_users')
    .select('id, legacy_assignee')
    .eq('telegram_id', validation.user.id)
    .maybeSingle()

  if (appUserError) {
    console.error('[telegram-auth] app_users lookup failed:', appUserError.message)
    return json({ ok: false, error: 'auth_unavailable' }, 500)
  }
  if (!appUser) return json({ ok: false, error: 'not_allowed' }, 403)

  const assignee = appUser.legacy_assignee as LegacyAssignee | null
  if (assignee !== 'nick' && assignee !== 'galya') {
    // Пользователи без legacy-моста подключатся после data-refactor Фазы 2.
    return json({ ok: false, error: 'account_not_ready' }, 403)
  }

  const email = emailFor(assignee)
  if (!email) return json({ ok: false, error: 'telegram_auth_not_configured' }, 503)

  // Генерируем одноразовый token hash без отправки письма, затем обмениваем
  // его на обычную Supabase Auth session (access + refresh tokens).
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  })

  if (linkError || !link.properties?.hashed_token) {
    console.error('[telegram-auth] generateLink failed:', linkError?.message)
    return json({ ok: false, error: 'auth_unavailable' }, 500)
  }

  const cookiesToSet: CookieToSet[] = []
  const auth = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: cookies => {
        cookiesToSet.push(...cookies)
      },
    },
  })

  const { data: { session }, error: verifyError } = await auth.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: 'magiclink',
  })

  if (verifyError || !session) {
    console.error('[telegram-auth] verifyOtp failed:', verifyError?.message)
    return json({ ok: false, error: 'auth_unavailable' }, 500)
  }

  return json({ ok: true }, 200, cookiesToSet)
}
