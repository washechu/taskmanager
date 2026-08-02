import { FIXED_TAGS, type Tag } from './types'

/** Серверные записи перекрывают встроенный fallback с тем же name+scope. */
export function mergeTagCatalog(remoteTags: Tag[]): Tag[] {
  const byScopeAndName = new Map<string, Tag>()
  for (const tag of FIXED_TAGS) byScopeAndName.set(`${tag.scope}:${tag.name}`, tag)
  for (const tag of remoteTags) byScopeAndName.set(`${tag.scope}:${tag.name}`, tag)
  return Array.from(byScopeAndName.values()).sort((a, b) =>
    a.scope.localeCompare(b.scope) || a.name.localeCompare(b.name, 'ru'),
  )
}

/** В режиме «Все контексты» одинаковые встроенные теги показываем один раз. */
export function uniqueTagsByName(tags: Tag[]): Tag[] {
  return Array.from(new Map(tags.map(tag => [tag.name, tag])).values())
}
