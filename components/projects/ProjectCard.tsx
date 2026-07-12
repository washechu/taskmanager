'use client'

import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CATEGORIES, ASSIGNEES, type Project } from '@/lib/types'
import type { Task } from '@/lib/types'
import { formatRelativeDate } from '@/lib/dates'
import { format } from 'date-fns'
import { isFutureRecurringTask } from '@/lib/recurrence'

interface ProjectCardProps {
  project: Project
  tasks: Task[]
  onOpen: (project: Project) => void
}

export function ProjectCard({ project, tasks, onOpen }: ProjectCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: project.id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const todayIso = format(new Date(), 'yyyy-MM-dd')
  const projectTasks = tasks.filter(t => t.project_id === project.id && !isFutureRecurringTask(t, todayIso))
  const doneTasks = projectTasks.filter(t => t.status === 'done').length
  const isOverdue = project.due_date && new Date(project.due_date) < new Date() && project.status !== 'done'

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
    >
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="mt-0.5 cursor-grab touch-none text-gray-400 hover:text-gray-500 active:cursor-grabbing"
          tabIndex={-1}
        >
          ⠿
        </button>
        <button
          onClick={() => onOpen(project)}
          className="flex-1 text-left"
        >
          <span className="block line-clamp-2 text-base font-medium leading-snug text-gray-900 hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400 md:text-sm">
            {project.title}
          </span>
          {project.description?.trim() && (
            <span
              className="mt-1 block line-clamp-3 text-sm text-gray-400 dark:text-gray-500 md:text-xs"
              title={project.description}
            >
              {project.description.trim()}
            </span>
          )}
        </button>
      </div>

      {/* Meta */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
          {CATEGORIES[project.category].label}
        </span>
        {project.assignees.length > 0 && (
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
            {project.assignees.map(a => ASSIGNEES[a].label).join(' + ')}
          </span>
        )}
        {projectTasks.length > 0 && (
          <span className="text-xs text-gray-400">
            {doneTasks}/{projectTasks.length} задач
          </span>
        )}
        {project.due_date && (
          <span className={`text-xs ${isOverdue ? 'text-red-500 font-medium' : 'text-gray-400'}`}>
            {isOverdue ? '⚠️ ' : '📅 '}{formatRelativeDate(project.due_date)}
          </span>
        )}
      </div>

      {projectTasks.length > 0 && (
        <div className="ml-6 mt-2 h-1.5 w-[calc(100%-1.5rem)] overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
          <div
            className="h-full rounded-full bg-green-500 transition-all"
            style={{ width: `${(doneTasks / projectTasks.length) * 100}%` }}
          />
        </div>
      )}
    </div>
  )
}
