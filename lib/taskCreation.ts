import type { Project, Task } from './types'

type TaskFormData = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>
type TaskProjectDefaults = Pick<Project, 'id' | 'category' | 'assignees'>

/**
 * Задача, созданная из карточки проекта, всегда наследует связь, контекст
 * и участников проекта. Теги при этом остаются самостоятельным выбором
 * задачи: контекст «Рабочее» не превращается в тег «💼 Работа».
 */
export function applyProjectToTask(data: TaskFormData, project: TaskProjectDefaults): TaskFormData {
  return {
    ...data,
    project_id: project.id,
    category: project.category,
    assignees: [...project.assignees],
  }
}
