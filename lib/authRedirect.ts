export const DEFAULT_AUTH_DESTINATION = '/today'

/** Разрешаем после входа только внутренние пути без protocol-relative redirect. */
export function safeNextPath(value: string | null | undefined): string {
  if (
    !value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')
    || value.startsWith('/login') || value.startsWith('/auth')
  ) return DEFAULT_AUTH_DESTINATION
  return value
}
