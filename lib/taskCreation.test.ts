import { describe, expect, it } from 'vitest'
import { applyProjectToTask } from './taskCreation'
import type { Task } from './types'

const task: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'> = {
  title: 'Подготовить отчёт',
  description: null,
  status: 'todo',
  priority: 'medium',
  category: 'personal',
  project_id: null,
  assignees: [],
  due_date: null,
  start_date: null,
  tags: [],
  invited_by: null,
  invite_status: 'none',
}

describe('applyProjectToTask', () => {
  it('сохраняет связь с рабочим проектом без автоматического тега', () => {
    const result = applyProjectToTask(task, {
      id: 'work-project',
      category: 'work',
      assignees: ['nick'],
    })

    expect(result.project_id).toBe('work-project')
    expect(result.category).toBe('work')
    expect(result.assignees).toEqual(['nick'])
    expect(result.tags).toEqual([])
  })
})
