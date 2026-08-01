'use client'

import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { KanbanColumn } from './KanbanColumn'
import { TaskCard } from './TaskCard'
import { TaskModal } from './TaskModal'
import { TaskForm } from './TaskForm'
import { Modal } from '@/components/ui/Modal'
import { KANBAN_STATUSES, type Task, type Status, type Assignee, type RecurrenceInput } from '@/lib/types'
import type { Project } from '@/lib/types'

interface KanbanBoardProps {
  tasks: Task[]
  projects: Project[]
  currentUser: Assignee
  onMove: (id: string, status: Status) => Promise<{ error: unknown }>
  onUpdate: (id: string, updates: Partial<Task>) => Promise<{ error: unknown }>
  onDelete: (id: string) => Promise<{ error: unknown }>
  onStopRecurrence?: (recurrenceId: string) => Promise<{ error: unknown }>
  onMakeRecurring?: (taskId: string, recurrence: RecurrenceInput) => Promise<{ error: unknown }>
  onCreate: (task: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>) => Promise<{ data: Task | null; error: unknown }>
  onProjectOpen?: (projectId: string) => void
}

export function KanbanBoard({
  tasks, projects, currentUser, onMove, onUpdate, onDelete, onStopRecurrence, onMakeRecurring, onCreate, onProjectOpen,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 10 } })
  )

  const handleDragStart = ({ active }: DragStartEvent) => {
    const task = tasks.find(t => t.id === active.id)
    if (task) setActiveTask(task)
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveTask(null)
    if (!over) return
    const task = tasks.find(t => t.id === active.id)
    if (!task) return

    // Цель дропа — либо колонка (KANBAN_STATUSES), либо другая задача в той
    // же колонке. cancelled-задачу через DnD не получить — её колонки нет.
    const targetStatus = (KANBAN_STATUSES as readonly string[]).includes(over.id as string)
      ? (over.id as Status)
      : tasks.find(t => t.id === over.id)?.status

    if (targetStatus && targetStatus !== task.status) {
      onMove(task.id, targetStatus)
    }
  }

  const handleCreate = async (data: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>) => {
    await onCreate({ ...data, status: 'todo', priority: 'medium' })
    setCreating(false)
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTask(null)}
      >
        <div className={`flex gap-3 overflow-x-auto pb-4 snap-x md:snap-none ${activeTask ? 'snap-none' : 'snap-mandatory'}`}>
          {KANBAN_STATUSES.map(status => (
            <KanbanColumn
              key={status}
              status={status}
              tasks={tasks.filter(t => t.status === status)}
              projects={projects}
              onTaskOpen={task => setSelectedTask(task)}
              onProjectOpen={(id) => onProjectOpen?.(id)}
              onAddTask={() => setCreating(true)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask && (
            <div className="rotate-2 opacity-90">
              <TaskCard
                task={activeTask}
                projects={projects}
                onOpen={() => {}}
              />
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
            setSelectedTask(prev => prev ? { ...prev, ...updates } : null)
            return result
          }}
          onDelete={onDelete}
          onStopRecurrence={onStopRecurrence}
          onMakeRecurring={onMakeRecurring}
          onClose={() => setSelectedTask(null)}
        />
      )}

      {/* Create task sheet */}
      {creating && (
        <Modal onClose={() => setCreating(false)} title="Новая задача">
          <TaskForm
            defaultAssignee={currentUser}
            onSubmit={handleCreate}
            onCancel={() => setCreating(false)}
            submitLabel="Создать"
          />
        </Modal>
      )}
    </>
  )
}
