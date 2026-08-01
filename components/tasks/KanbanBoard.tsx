'use client'

import { useEffect, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { KanbanColumn } from './KanbanColumn'
import { TaskModal } from './TaskModal'
import { KANBAN_STATUSES, type Task, type Status, type Assignee, type InviteResponse, type RecurrenceInput } from '@/lib/types'
import type { Project } from '@/lib/types'

interface KanbanBoardProps {
  tasks: Task[]
  projects: Project[]
  currentUser: Assignee
  onMove: (id: string, status: Status) => Promise<{ error: unknown }>
  onUpdate: (id: string, updates: Partial<Task>) => Promise<{ error: unknown }>
  onRespondToInvite: (id: string, response: InviteResponse, actor: Assignee) => Promise<{ data: Task | null; error: unknown }>
  onDelete: (id: string) => Promise<{ error: unknown }>
  onStopRecurrence?: (recurrenceId: string) => Promise<{ error: unknown }>
  onMakeRecurring?: (taskId: string, recurrence: RecurrenceInput) => Promise<{ error: unknown }>
  onProjectOpen?: (projectId: string) => void
}

const columnCollisionDetection: CollisionDetection = args => {
  const pointerHits = pointerWithin(args)
  const pointerColumns = pointerHits.filter(hit =>
    (KANBAN_STATUSES as readonly string[]).includes(String(hit.id)),
  )
  if (pointerColumns.length > 0) return pointerColumns

  return closestCenter(args)
}

export function KanbanBoard({
  tasks, projects, currentUser, onMove, onUpdate, onRespondToInvite, onDelete, onStopRecurrence, onMakeRecurring, onProjectOpen,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)
  const selectedTaskId = selectedTask?.id

  // Если партнёр ответил или изменил задачу с другого устройства, держим
  // уже открытую карточку синхронной с realtime-списком.
  useEffect(() => {
    if (!selectedTaskId) return
    const freshTask = tasks.find(task => task.id === selectedTaskId)
    if (freshTask) setSelectedTask(freshTask)
  }, [tasks, selectedTaskId])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 10 } })
  )

  const handleDragStart = ({ active }: DragStartEvent) => {
    const task = tasks.find(t => t.id === active.id)
    if (task) setActiveTask(task)
  }

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    setActiveTask(null)
    if (!over) return
    const task = tasks.find(t => t.id === active.id)
    if (!task) return

    // Каждая колонка — самостоятельная droppable-зона. cancelled-задачу
    // через DnD не получить: её колонки в канбане нет.
    const targetStatus = over.data.current?.status as Status | undefined
      ?? ((KANBAN_STATUSES as readonly string[]).includes(String(over.id)) ? over.id as Status : undefined)

    if (targetStatus && targetStatus !== task.status) {
      setMoveError(null)
      const result = await onMove(task.id, targetStatus)
      if (result.error) {
        console.error('Task move failed:', result.error)
        setMoveError('Не удалось перенести задачу. Попробуй ещё раз.')
      }
    }
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={columnCollisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTask(null)}
      >
        {moveError && (
          <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {moveError}
          </p>
        )}
        <div className={`flex items-stretch gap-3 overflow-x-auto pb-4 snap-x md:snap-none ${activeTask ? 'snap-none' : 'snap-mandatory'}`}>
          {KANBAN_STATUSES.map(status => (
            <KanbanColumn
              key={status}
              status={status}
              tasks={tasks.filter(t => t.status === status)}
              projects={projects}
              onTaskOpen={task => setSelectedTask(task)}
              onProjectOpen={(id) => onProjectOpen?.(id)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask && (
            <div className="w-[min(18rem,85vw)] rotate-2 rounded-xl border border-blue-200 bg-white p-3 shadow-xl opacity-95 dark:border-blue-800 dark:bg-gray-900">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{activeTask.title}</p>
              {activeTask.description?.trim() && (
                <p className="text-clamp-2 mt-1 text-xs text-gray-400">{activeTask.description.trim()}</p>
              )}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* Task modal */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          projects={projects}
          currentUser={currentUser}
          onUpdate={async (id, updates) => {
            const result = await onUpdate(id, updates)
            if (!result.error) setSelectedTask(prev => prev ? { ...prev, ...updates } : null)
            return result
          }}
          onRespondToInvite={async (id, response, actor) => {
            const result = await onRespondToInvite(id, response, actor)
            if (result.data) setSelectedTask(result.data)
            return result
          }}
          onDelete={onDelete}
          onStopRecurrence={onStopRecurrence}
          onMakeRecurring={onMakeRecurring}
          onClose={() => setSelectedTask(null)}
        />
      )}

    </>
  )
}
