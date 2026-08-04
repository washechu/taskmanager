import type { Tag } from './types'

/** Убирает возможные дубли БД и задаёт стабильный порядок каталога. */
export function normalizeTagCatalog(remoteTags: Tag[]): Tag[] {
  const byScopeAndName = new Map<string, Tag>()
  for (const tag of remoteTags) byScopeAndName.set(`${tag.scope}:${tag.name}`, tag)
  return Array.from(byScopeAndName.values()).sort((a, b) =>
    a.scope.localeCompare(b.scope) || a.name.localeCompare(b.name, 'ru'),
  )
}
