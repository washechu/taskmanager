'use client'

import { useState, useEffect, Suspense } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams, useRouter } from 'next/navigation'
import { KanbanBoard } from '@/components/tasks/KanbanBoard'
import { CalendarView } from '@/components/tasks/CalendarView'
import { ListView } from '@/components/tasks/ListView'
// AnalyticsView ленивый — recharts (~110 KB) грузится только при view=analytics.
const AnalyticsView = dynamic(
  () => import('@/components/tasks/AnalyticsView').then(m => m.AnalyticsView),
  {
    ssr: false,
    loading: () => <div className="p-8 text-center text-sm text-gray-400">Загрузка аналитики…</div>,
  },
)
import { TaskModal } from '@/components/tasks/TaskModal'
import { TaskForm } from '@/components/tasks/TaskForm'
import { TaskFilters, applyTaskFilters, type TaskFilterState } from '@/components/tasks/TaskFilters'
import { MobileViewTabs } from '@/components/ui/Navigation'
import { Fab } from '@/components/ui/Fab'
import { Modal } from '@/components/ui/Modal'
import { KanbanSkeleton } from '@/components/ui/KanbanSkeleton'
import { useTasks } from '@/lib/hooks/useTasks'
import { useProjects } from '@/lib/hooks/useProjects'
import { useCurrentUser } from '@/lib/hooks/useCurrentUser'
import { TagsProvider } from '@/lib/contexts/TagsContext'
import { applyProjectToTask } from '@/lib/taskCreation'
import type { Task, Status } from '@/lib/types'

const DEFAULT_FILTERS: TaskFilterState = {
  category: 'all',
  assignee: 'all',
  tags: [],
}

function TasksPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const view = (searchParams.get('view') ?? 'kanban') as 'kanban' | 'list' | 'calendar' | 'analytics'
  const openTaskId = searchParams.get('open')
  const createForProjectId = searchParams.get('create')

  const {
    tasks, loading, createTask, updateTask, deleteTask, respondToInvite,
  } = useTasks()
  const { projects, loading: projectsLoading } = useProjects()
  const currentUser = useCurrentUser()
  // Audit-комментарии пишет DB-триггер trg_audit_task_changes (м.027) —
  // здесь больше не нужна клиентская обёртка.
  const [filters, setFilters] = useState<TaskFilterState>(DEFAULT_FILTERS)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [creating, setCreating] = useState<{ projectId?: string | null } | null>(null)
  const selectedTaskId = selectedTask?.id

  useEffect(() => {
    if (!selectedTaskId) return
    const freshTask = tasks.find(task => task.id === selectedTaskId)
    if (freshTask) setSelectedTask(freshTask)
  }, [tasks, selectedTaskId])

  // Auto-open task from ?open=<id>
  useEffect(() => {
    if (!openTaskId) return
    const task = tasks.find(t => t.id === openTaskId)
    if (task) setSelectedTask(task)
  }, [openTaskId, tasks])

  // Auto-open task creation from ?create=<projectId|new>
  useEffect(() => {
    if (createForProjectId === null) return
    // Не открываем форму с неполными defaults: раньше projects ещё были
    // пустыми, форма стартовала как personal, а смена на work сбрасывала
    // project_id. Ждём проект и только потом монтируем TaskForm.
    if (createForProjectId !== 'new' && projectsLoading) return
    const project = projects.find(item => item.id === createForProjectId)
    setCreating({ projectId: project?.id ?? null })
    // Strip ?create= from URL once consumed
    const sp = new URLSearchParams(searchParams.toString())
    sp.delete('create')
    router.replace(`/tasks${sp.toString() ? `?${sp}` : ''}`, { scroll: false })
  }, [createForProjectId, projectsLoading, projects, router, searchParams])

  const closeTaskModal = () => {
    setSelectedTask(null)
    if (openTaskId) {
      const sp = new URLSearchParams(searchParams.toString())
      sp.delete('open')
      router.replace(`/tasks${sp.toString() ? `?${sp}` : ''}`, { scroll: false })
    }
  }

  const navigateToProject = (projectId: string) => {
    router.push(`/projects?open=${projectId}`)
  }

  /** Wrap moveTask (status-only update) — same audit treatment */
  const handleMove = async (id: string, status: Status) => {
    return updateTask(id, { status })
  }

  const handleCreate = async (
    data: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>,
  ) => {
    const project = creating?.projectId
      ? projects.find(item => item.id === creating.projectId) ?? null
      : null
    const payload = project ? applyProjectToTask(data, project) : data
    await createTask({ ...payload, status: 'todo', priority: 'medium' })
    setCreating(null)
  }

  const filteredTasks = applyTaskFilters(tasks, filters, currentUser.assignee)
  const hasFilters = filters.assignee !== 'all' || filters.tags.length > 0

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-gray-200 bg-white px-4 py-4 dark:border-gray-800 dark:bg-gray-900">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Задачи</h1>
          <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
            Разовые дела и планы. Без даты остаются в беклоге.
          </p>
        </div>
        {!currentUser.loading && !currentUser.assignee && (
          <p className="mt-2 rounded-md bg-yellow-50 px-2 py-1 text-xs text-yellow-700 dark:bg-yellow-950 dark:text-yellow-400">
            ⚠️ Email <b>{currentUser.email}</b> не распознан. Проверь переменные окружения.
          </p>
        )}
        <div className="mt-4">
          <MobileViewTabs basePath="/tasks" subs={[
            { view: 'kanban',    label: 'Канбан',    icon: '📋' },
            { view: 'list',      label: 'Список',    icon: '📄' },
            { view: 'calendar',  label: 'Календарь', icon: '📅' },
            { view: 'analytics', label: 'Аналитика', icon: '📊' },
          ]} />
        </div>
        <TaskFilters
          filters={filters}
          currentUserAssignee={currentUser.assignee}
          onChange={setFilters}
        />
      </div>

      {/* View body */}
      <div className="app-scroll-with-fab flex-1 overflow-auto p-4">
        {loading ? (
          <KanbanSkeleton />
        ) : filteredTasks.length === 0 && hasFilters ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <p className="text-sm text-gray-400">Ничего не найдено</p>
              <button
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="mt-2 text-sm text-blue-600 underline"
              >
                Сбросить фильтры
              </button>
            </div>
          </div>
        ) : view === 'kanban' ? (
          <KanbanBoard
            tasks={filteredTasks}
            projects={projects}
            currentUser={currentUser.assignee ?? 'nick'}
            onMove={handleMove}
            onUpdate={updateTask}
            onRespondToInvite={respondToInvite}
            onDelete={deleteTask}
            onProjectOpen={navigateToProject}
          />
        ) : view === 'list' ? (
          <ListView
            tasks={filteredTasks}
            projects={projects}
            onTaskOpen={setSelectedTask}
          />
        ) : view === 'calendar' ? (
          <CalendarView
            tasks={filteredTasks}
            projects={projects}
            onTaskOpen={setSelectedTask}
          />
        ) : (
          <AnalyticsView
            tasks={filteredTasks}
            projects={projects}
            onTaskOpen={setSelectedTask}
          />
        )}
      </div>

      <Fab label="Задача" onClick={() => setCreating({})} />

      {selectedTask && (
        <TaskModal
          task={selectedTask}
          projects={projects}
          currentUser={currentUser.assignee ?? 'nick'}
          onUpdate={async (id, updates) => {
            const result = await updateTask(id, updates)
            if (!result.error) setSelectedTask(prev => prev ? { ...prev, ...updates } : null)
            return result
          }}
          onRespondToInvite={async (id, response, actor) => {
            const result = await respondToInvite(id, response, actor)
            if (result.data) setSelectedTask(result.data)
            return result
          }}
          onDelete={deleteTask}
          onClose={closeTaskModal}
        />
      )}

      {creating && (
        <Modal
          onClose={() => setCreating(null)}
          title={creating.projectId
            ? `Новая задача · ${projects.find(project => project.id === creating.projectId)?.title ?? 'Проект'}`
            : 'Новая задача'}
        >
          <TaskForm
            initial={{
              project_id: creating.projectId ?? null,
              category: projects.find(project => project.id === creating.projectId)?.category,
              assignees: projects.find(project => project.id === creating.projectId)?.assignees,
            }}
            defaultAssignee={currentUser.assignee}
            lockCategory={!!creating.projectId}
            onSubmit={handleCreate}
            onCancel={() => setCreating(null)}
            submitLabel="Создать"
          />
        </Modal>
      )}
    </div>
  )
}

export default function TasksPage() {
  return (
    <TagsProvider>
      <Suspense fallback={<div className="p-8 text-sm text-gray-400">Загрузка...</div>}>
        <TasksPageInner />
      </Suspense>
    </TagsProvider>
  )
}
