import { describe, expect, it } from 'vitest'
import { mergeTagCatalog, uniqueTagsByName } from './tagCatalog'
import type { Tag } from './types'

describe('tag catalog', () => {
  it('keeps separate personal and family contexts', () => {
    const tags = mergeTagCatalog([])
    expect(tags.some(tag => tag.name === '🏠 Дом' && tag.scope === 'personal')).toBe(true)
    expect(tags.some(tag => tag.name === '🏠 Дом' && tag.scope === 'family')).toBe(true)
  })

  it('prefers a database row over its built-in fallback', () => {
    const remote: Tag = {
      id: 'db-home', name: '🏠 Дом', color: 'green', scope: 'personal', created_at: '2026-08-02',
    }
    const tags = mergeTagCatalog([remote])
    expect(tags.find(tag => tag.name === remote.name && tag.scope === remote.scope)).toEqual(remote)
  })

  it('deduplicates equal names in the all-context filter', () => {
    const homes = uniqueTagsByName(mergeTagCatalog([])).filter(tag => tag.name === '🏠 Дом')
    expect(homes).toHaveLength(1)
  })
})
