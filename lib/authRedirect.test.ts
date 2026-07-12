import { describe, expect, it } from 'vitest'
import { safeNextPath } from './authRedirect'

describe('safeNextPath', () => {
  it('сохраняет deep link в задачу', () => {
    expect(safeNextPath('/tasks?open=abc')).toBe('/tasks?open=abc')
  })

  it('отклоняет внешние и protocol-relative redirect', () => {
    expect(safeNextPath('https://example.com')).toBe('/today')
    expect(safeNextPath('//example.com')).toBe('/today')
    expect(safeNextPath('/\\example.com')).toBe('/today')
    expect(safeNextPath('/login?next=/tasks')).toBe('/today')
    expect(safeNextPath(null)).toBe('/today')
  })
})
