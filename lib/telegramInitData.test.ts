import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { validateTelegramInitData } from './telegramInitData'

const BOT_TOKEN = '123456789:test_bot_token'
const NOW = 1_800_000_000

function signedInitData(overrides: Record<string, string> = {}) {
  const params = new URLSearchParams({
    auth_date: String(NOW - 10),
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    user: JSON.stringify({
      id: 123456789,
      first_name: 'Никита',
      username: 'nick',
      language_code: 'ru',
    }),
    ...overrides,
  })

  const dataCheckString = Array.from(params.entries())
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')
  const secretKey = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest()
  const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex')
  params.set('hash', hash)
  return params.toString()
}

describe('validateTelegramInitData', () => {
  it('принимает свежие данные с корректной подписью', () => {
    expect(validateTelegramInitData(signedInitData(), BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({
        ok: true,
        authDate: NOW - 10,
        user: {
          id: 123456789,
          first_name: 'Никита',
          username: 'nick',
          language_code: 'ru',
        },
      })
  })

  it('отвергает данные после изменения подписанного поля', () => {
    const params = new URLSearchParams(signedInitData())
    params.set('auth_date', String(NOW))
    expect(validateTelegramInitData(params.toString(), BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'invalid_hash' })
  })

  it('отвергает подпись от другого бота', () => {
    expect(validateTelegramInitData(signedInitData(), 'other-token', { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'invalid_hash' })
  })

  it('отвергает initData старше пяти минут', () => {
    const raw = signedInitData({ auth_date: String(NOW - 301) })
    expect(validateTelegramInitData(raw, BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'expired' })
  })

  it('отвергает дату далеко в будущем', () => {
    const raw = signedInitData({ auth_date: String(NOW + 31) })
    expect(validateTelegramInitData(raw, BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'future' })
  })

  it('отвергает отсутствующего пользователя и дублированные поля', () => {
    expect(validateTelegramInitData(signedInitData({ user: '' }), BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'missing_user' })

    const duplicate = `${signedInitData()}&auth_date=${NOW}`
    expect(validateTelegramInitData(duplicate, BOT_TOKEN, { nowSeconds: NOW }))
      .toEqual({ ok: false, reason: 'malformed' })
  })
})
