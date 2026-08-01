'use client'

import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { TagChip } from '@/components/ui/TagChip'
import { CATEGORIES, ASSIGNEES, type Task } from '@/lib/types'
import type { Project } from '@/lib/types'
import { useTags } from '@/lib/hooks/useTags'
import { dueStatus, dueIcon } from '@/lib/dueStatus'
import { computeTaskStats, formatDays } from '@/lib/taskStats'
import { formatRelativeDate } from '@/lib/dates'

interface TaskCardProps {
  task: Task
  projects: Project[]
  onOpen: (task: Task) => void
  onProjectOpen?: (projectId: string) => void
}

export function TaskCard({ task, projects, onOpen, onProjectOpen }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { status: task.status },
  })
  const { tags: allTags } = useTags()

  const style = {
    transform: CSS.Transform.toString(transform),
    // DragOverlay уже рисует переносимую карточку. Исходник оставляем в
    // раскладке, но скрываем: иначе iOS Safari композитит оба transform-слоя
    // и показывает растянутый полупрозрачный «призрак» карточки.
    opacity: isDragging ? 0 : 1,
  }

  const project = projects.find(p => p.id === task.project_id)
  const isTaskActive = task.status === 'todo' || task.status === 'in_progress'
  const due = dueStatus(task)
  const dueCls =
    due === 'overdue' ? 'text-red-500 font-medium' :
    due === 'today'   ? 'text-orange-500 font-medium' :
                        'text-gray-400'

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group min-w-0 rounded-xl border border-gray-100 bg-white p-3 shadow-sm hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Drag handle + title block — clicking title or description opens modal */}
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="-ml-1 flex h-10 w-10 flex-shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-xl text-lg text-gray-400 hover:bg-gray-100 hover:text-gray-500 active:cursor-grabbing dark:hover:bg-gray-800"
          tabIndex={-1}
          aria-label="Перетащить"
        >
          ⠿
        </button>
        <button
          onClick={() => onOpen(task)}
          className="min-w-0 flex-1 text-left"
        >
          <span className="text-clamp-2 block max-w-full break-words text-base font-medium leading-snug text-gray-900 [overflow-wrap:anywhere] hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400 md:text-sm">
            {task.title}
          </span>
          {task.description?.trim() && (
            <span
              className="text-clamp-2 mt-1 block max-w-full break-words text-sm text-gray-400 [overflow-wrap:anywhere] dark:text-gray-500 md:text-xs"
              title={task.description}
            >
              {task.description.trim()}
            </span>
          )}
        </button>
      </div>

      {/* Meta */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-10">
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
          {CATEGORIES[task.category].label}
        </span>
        {isTaskActive && task.invite_status === 'pending' && (
          <span className="rounded-full bg-yellow-50 px-2 py-0.5 text-xs text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300">
            ⏳ Ждёт ответа
          </span>
        )}
        {isTaskActive && task.invite_status === 'tentative' && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            🤔 Думает
          </span>
        )}
        {task.recurrence_id && (
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            🔁 Регулярное
          </span>
        )}
        {project && (
          <button
            onClick={e => { e.stopPropagation(); onProjectOpen?.(project.id) }}
            className="max-w-[160px] truncate rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 hover:bg-indigo-100 hover:underline dark:bg-indigo-950 dark:text-indigo-300 dark:hover:bg-indigo-900"
            title={`Перейти к проекту: ${project.title}`}
          >
            📁 {project.title}
          </button>
        )}
        {task.assignees.length > 0 && (
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
            {task.assignees.map(a => ASSIGNEES[a].label).join(' + ')}
          </span>
        )}
        {task.status === 'done' && task.completed_at ? (
          <span className="text-xs text-gray-400">
            ✓ {formatRelativeDate(task.completed_at)}
          </span>
        ) : task.due_date && (
          <span className={`text-xs ${dueCls}`}>
            {due && due !== 'future' ? `${dueIcon(due)} ` : '📅 '}{formatRelativeDate(task.due_date)}
          </span>
        )}
        {task.status === 'in_progress' && task.start_date && (
          <span className="text-xs text-orange-600 dark:text-orange-400" title="В работе">
            ⏱ {formatDays(computeTaskStats(task).inProgressDays)}д
          </span>
        )}
        {task.tags.slice(0, 3).map(tag => (
          <TagChip key={tag} name={tag} tags={allTags} />
        ))}
        {task.tags.length > 3 && (
          <span className="text-xs text-gray-400">+{task.tags.length - 3}</span>
        )}
      </div>
    </div>
  )
}
