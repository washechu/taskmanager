'use client'

import { useEffect, useState } from 'react'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { IconButton } from '@/components/ui/IconButton'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TextArea } from '@/components/ui/TextArea'
import { DateInput } from '@/components/ui/DateInput'
import { AssigneePicker } from '@/components/ui/AssigneePicker'
import { formatShortDate } from '@/lib/dates'
import {
  STATUSES, CATEGORIES, ASSIGNEES,
  type Project, type Category, type Assignee,
} from '@/lib/types'
import type { Task } from '@/lib/types'

type ProjectFormData = Omit<Project, 'id' | 'created_at' | 'updated_at'>

interface ProjectModalProps {
  project: Project
  tasks: Task[]
  currentUser?: Assignee | null
  onUpdate: (id: string, updates: Partial<Project>) => Promise<{ error: unknown }>
  onDelete: (id: string) => Promise<{ error: unknown }>
  onClose: () => void
  onTaskOpen?: (taskId: string) => void
  onCreateTask?: (projectId: string) => void
}

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300'

export function ProjectForm({
  initial,
  defaultAssignee,
  onSubmit,
  onCancel,
  submitLabel = 'Сохранить',
}: {
  initial?: Partial<ProjectFormData>
  defaultAssignee?: Assignee | null
  onSubmit: (data: ProjectFormData) => Promise<void>
  onCancel: () => void
  submitLabel?: string
}) {
  const [form, setForm] = useState<ProjectFormData>({
    title: initial?.title ?? '',
    description: initial?.description ?? null,
    status: initial?.status ?? 'todo',
    category: initial?.category ?? 'personal',
    assignees: initial?.assignees ?? (defaultAssignee ? [defaultAssignee] : []),
    start_date: initial?.start_date ?? null,
    due_date: initial?.due_date ?? null,
  })
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof ProjectFormData>(k: K, v: ProjectFormData[K]) => setForm(f => ({ ...f, [k]: v }))

  // Личное всегда у текущего пользователя — пикер скрыт, схлопываем при свитче.
  useEffect(() => {
    if (form.category === 'family' || !defaultAssignee) return
    if (form.assignees.length === 1 && form.assignees[0] === defaultAssignee) return
    setForm(f => ({ ...f, assignees: [defaultAssignee] }))
  }, [form.category, form.assignees, defaultAssignee])

  const needsAssignee = form.category === 'family' && form.assignees.length === 0
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)
    await onSubmit(form)
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label className={LABEL_CLASS}>Название *</label>
        <Input
          autoFocus
          value={form.title}
          onChange={e => set('title', e.target.value)}
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label className={LABEL_CLASS}>Контекст</label>
          <Select
            value={form.category}
            onChange={e => set('category', e.target.value as Category)}
            className="min-w-0 w-full max-w-full"
          >
            {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
          </Select>
        </div>
        <div className="min-w-0">
          <label className={LABEL_CLASS}>Дедлайн</label>
          <DateInput
            value={form.due_date ?? ''}
            onChange={v => set('due_date', v || null)}
          />
        </div>
        {form.category === 'family' && (
          <div className="col-span-2 min-w-0">
            <label className={LABEL_CLASS}>
              Участники <span className="text-red-500">*</span>
            </label>
            <AssigneePicker
              value={form.assignees}
              onChange={(next: Assignee[]) => set('assignees', next)}
              invalid={needsAssignee}
            />
            {needsAssignee && (
              <p className="mt-0.5 text-xs text-red-500">Для семейных проектов отметь хотя бы одного</p>
            )}
          </div>
        )}
      </div>

      <div>
        <label className={LABEL_CLASS}>Описание</label>
        <TextArea
          value={form.description ?? ''}
          onChange={e => set('description', e.target.value || null)}
          rows={3}
          placeholder="Цель проекта, к чему он ведёт"
        />
      </div>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button>
        <Button type="submit" disabled={saving || !form.title.trim()}>
          {saving ? 'Сохранение...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

export function ProjectModal({ project, tasks, currentUser, onUpdate, onDelete, onClose, onTaskOpen, onCreateTask }: ProjectModalProps) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const projectTasks = tasks.filter(t => t.project_id === project.id)
  const activeTasks = projectTasks.filter(t => !['done', 'cancelled'].includes(t.status)).length

  const handleUpdate = async (data: ProjectFormData) => {
    await onUpdate(project.id, data)
    setEditing(false)
  }

  const handleDelete = async () => {
    await onDelete(project.id)
    onClose()
  }

  return (
    <Modal
      onClose={onClose}
      title={editing ? 'Редактировать проект' : project.title}
      headerActions={!editing && (
        <>
          <IconButton size="sm" onClick={() => setEditing(true)} aria-label="Редактировать">✏️</IconButton>
          <IconButton size="sm" tone="danger" onClick={() => setConfirmDelete(true)} aria-label="Удалить">🗑️</IconButton>
        </>
      )}
    >
      {editing ? (
        <ProjectForm initial={project} defaultAssignee={currentUser ?? null} onSubmit={handleUpdate} onCancel={() => setEditing(false)} />
      ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-400 dark:bg-gray-800 dark:text-gray-400">
                  {CATEGORIES[project.category].label}
                </span>
                {project.assignees.length > 0 && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-400 dark:bg-gray-800 dark:text-gray-400">
                    {project.assignees.map(a => ASSIGNEES[a].label).join(' + ')}
                  </span>
                )}
              </div>

              {project.description && (
                <p className="whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-300">{project.description}</p>
              )}

              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                {project.due_date && (
                  <div>
                    <span className="text-xs text-gray-400">Дедлайн</span>
                    <p className="font-medium text-gray-600 dark:text-gray-100">{formatShortDate(project.due_date)}</p>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <h4 className="mb-3 flex items-baseline justify-between gap-2 border-b border-gray-100 pb-2 text-sm font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-100">
                  <span>Задачи</span>
                  <span className="text-xs font-normal text-gray-400">
                    {projectTasks.length > 0 ? `${activeTasks} активных` : 'пока нет'}
                  </span>
                </h4>
                {projectTasks.length > 0 && (
                    <ul className="space-y-0.5">
                      {projectTasks.slice(0, 15).map(t => (
                        <li key={t.id}>
                          <button
                            onClick={() => onTaskOpen?.(t.id)}
                            disabled={!onTaskOpen}
                            className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs text-gray-600 hover:bg-gray-50 hover:text-blue-600 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-blue-400 disabled:hover:bg-transparent"
                          >
                            <span className={`h-2 w-2 flex-shrink-0 rounded-full ${
                              t.status === 'done' ? 'bg-green-500' :
                              t.status === 'in_progress' ? 'bg-yellow-500' :
                              t.status === 'paused' ? 'bg-orange-500' :
                              'bg-gray-400'
                            }`} />
                            <span className="flex-1 truncate">{t.title}</span>
                            <span className="text-[11px] uppercase tracking-wide text-gray-400">
                              {STATUSES[t.status].label}
                            </span>
                          </button>
                        </li>
                      ))}
                      {projectTasks.length > 15 && (
                        <li className="px-1.5 text-xs text-gray-400">…ещё {projectTasks.length - 15}</li>
                      )}
                    </ul>
                )}
                {onCreateTask && (
                  <button
                    onClick={() => onCreateTask(project.id)}
                    className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:bg-blue-600 dark:hover:bg-blue-500 dark:focus-visible:ring-offset-gray-900"
                  >
                    + Создать задачу в проекте
                  </button>
                )}
              </div>
            </div>
          )}

      <ConfirmModal
        open={confirmDelete}
        title="Удалить проект?"
        message="Проект будет удалён. Связанные задачи останутся, но потеряют привязку к проекту."
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Modal>
  )
}
