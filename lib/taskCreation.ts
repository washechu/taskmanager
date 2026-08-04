import type { Project, Task } from './types'

type TaskFormData = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>
type TaskProjectDefaults = Pick<Project, 'id' | 'category'>

/**
 * Задача, созданная из карточки проекта, наследует только связь и контекст.
 * Участники и теги остаются явным выбором в форме задачи.
 */
export function applyProjectToTask(data: TaskFormData, project: TaskProjectDefaults): TaskFormData {
  return {
    ...data,
    project_id: project.id,
    category: project.category,
  }
}
