import type { Assignee, Task } from './types'

export type NewTask = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>

/** Минимальная личная задача, детали которой можно заполнить позже. */
export function buildQuickTask(
  rawTitle: string,
  assignee: Assignee | null | undefined,
  dueDate: string | null,
): NewTask {
  return {
    title: rawTitle.trim(),
    description: null,
    status: 'todo',
    priority: 'medium',
    category: 'personal',
    project_id: null,
    assignees: assignee ? [assignee] : [],
    due_date: dueDate,
    start_date: null,
    tags: [],
    invited_by: null,
    invite_status: 'none',
  }
}
