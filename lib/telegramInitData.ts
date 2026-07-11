import { createHmac, timingSafeEqual } from 'node:crypto'

export interface TelegramInitUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  language_code?: string
  is_bot?: boolean
}

export type TelegramInitDataResult =
  | { ok: true; user: TelegramInitUser; authDate: number }
  | {
      ok: false
      reason: 'malformed' | 'invalid_hash' | 'expired' | 'future' | 'missing_user'
    }

interface ValidateOptions {
  maxAgeSeconds?: number
  futureToleranceSeconds?: number
  nowSeconds?: number
}

/**
 * Проверяет Telegram Mini App initData по алгоритму из Bot API docs.
 * Важно передавать исходную строку initData, а не initDataUnsafe.
 */
export function validateTelegramInitData(
  rawInitData: string,
  botToken: string,
  options: ValidateOptions = {},
): TelegramInitDataResult {
  if (!rawInitData || !botToken || rawInitData.length > 16_384) {
    return { ok: false, reason: 'malformed' }
  }

  const params = new URLSearchParams(rawInitData)
  const entries = Array.from(params.entries())
  const keys = new Set<string>()

  for (const [key] of entries) {
    if (keys.has(key)) return { ok: false, reason: 'malformed' }
    keys.add(key)
  }

  const receivedHash = params.get('hash')
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
    return { ok: false, reason: 'malformed' }
  }

  const dataCheckString = entries
    .filter(([key]) => key !== 'hash')
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')

  // secret_key = HMAC_SHA256(key="WebAppData", data=bot_token)
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const expectedHash = createHmac('sha256', secretKey).update(dataCheckString).digest()
  const receivedHashBytes = Buffer.from(receivedHash, 'hex')

  if (
    receivedHashBytes.length !== expectedHash.length
    || !timingSafeEqual(receivedHashBytes, expectedHash)
  ) {
    return { ok: false, reason: 'invalid_hash' }
  }

  const authDate = Number(params.get('auth_date'))
  if (!Number.isSafeInteger(authDate) || authDate <= 0) {
    return { ok: false, reason: 'malformed' }
  }

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  const maxAge = options.maxAgeSeconds ?? 300
  const futureTolerance = options.futureToleranceSeconds ?? 30

  if (authDate > now + futureTolerance) return { ok: false, reason: 'future' }
  if (now - authDate > maxAge) return { ok: false, reason: 'expired' }

  const rawUser = params.get('user')
  if (!rawUser) return { ok: false, reason: 'missing_user' }

  try {
    const user = JSON.parse(rawUser) as Partial<TelegramInitUser>
    if (
      !Number.isSafeInteger(user.id)
      || !user.id
      || typeof user.first_name !== 'string'
      || user.first_name.length === 0
      || user.is_bot === true
    ) {
      return { ok: false, reason: 'missing_user' }
    }

    return { ok: true, user: user as TelegramInitUser, authDate }
  } catch {
    return { ok: false, reason: 'missing_user' }
  }
}
