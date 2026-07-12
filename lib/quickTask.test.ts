import { describe, expect, it } from 'vitest'
import { buildQuickTask } from './quickTask'

describe('buildQuickTask', () => {
  it('создаёт личную задачу с безопасными дефолтами', () => {
    expect(buildQuickTask('  Купить молоко  ', 'nick', null)).toEqual({
      title: 'Купить молоко',
      description: null,
      status: 'todo',
      priority: 'medium',
      category: 'personal',
      project_id: null,
      assignees: ['nick'],
      due_date: null,
      start_date: null,
      tags: [],
      invited_by: null,
      invite_status: 'none',
    })
  })

  it('принимает дату из контекста и loose-personal fallback', () => {
    const task = buildQuickTask('На сегодня', null, '2026-07-12')
    expect(task.due_date).toBe('2026-07-12')
    expect(task.assignees).toEqual([])
  })
})
