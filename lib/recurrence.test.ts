import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isFutureRecurringTask, recurrenceDates, validateRecurrence } from './recurrence'
import type { RecurrenceInput } from './types'

const base: RecurrenceInput = {
  schedule_type: 'weekdays',
  weekdays: [2, 5],
  monthdays: [],
  starts_on: '2026-07-14',
  ends_on: null,
}

describe('recurrence', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-12T09:00:00+03:00'))
  })

  afterEach(() => vi.useRealTimers())

  it('генерирует вторники и пятницы без дублей', () => {
    const dates = recurrenceDates(base, 13)
    expect(dates).toEqual(['2026-07-14', '2026-07-17', '2026-07-21', '2026-07-24'])
    expect(new Set(dates).size).toBe(dates.length)
  })

  it('уважает дату окончания', () => {
    expect(recurrenceDates({ ...base, ends_on: '2026-07-17' }, 55)).toEqual(['2026-07-14', '2026-07-17'])
  })

  it('не принимает пустое расписание и старт в прошлом', () => {
    expect(validateRecurrence({ ...base, weekdays: [] }, '2026-07-12')).toContain('день недели')
    expect(validateRecurrence({ ...base, starts_on: '2026-07-11' }, '2026-07-12')).toContain('прошлом')
  })

  it('отличает будущее занятие от обычной задачи', () => {
    expect(isFutureRecurringTask({ recurrence_id: 'series', occurrence_date: '2026-07-14' }, '2026-07-12')).toBe(true)
    expect(isFutureRecurringTask({ recurrence_id: null, occurrence_date: null }, '2026-07-12')).toBe(false)
  })
})
