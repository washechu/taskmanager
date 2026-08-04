import { describe, expect, it } from 'vitest'
import { normalizeTagCatalog } from './tagCatalog'

describe('tag catalog', () => {
  it('keeps equal names in separate contexts', () => {
    const tags = normalizeTagCatalog([
      { id: 'personal-home', name: '🏠 Дом', color: 'orange', scope: 'personal', created_at: '2026-08-02' },
      { id: 'family-home', name: '🏠 Дом', color: 'green', scope: 'family', created_at: '2026-08-02' },
    ])
    expect(tags).toHaveLength(2)
  })

  it('does not restore a deleted tag from a built-in fallback', () => {
    expect(normalizeTagCatalog([])).toEqual([])
  })
})
