'use client'

import { useEffect, useState } from 'react'
import {
  CATEGORIES,
  type Task, type Category, type Assignee,
} from '@/lib/types'
import { TagPicker } from '@/components/ui/TagPicker'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TextArea } from '@/components/ui/TextArea'
import { DateInput } from '@/components/ui/DateInput'
import { AssigneePicker } from '@/components/ui/AssigneePicker'

type TaskFormData = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>

interface TaskFormProps {
  initial?: Partial<TaskFormData>
  defaultAssignee?: Assignee | null
  /** В сценарии создания из проекта контекст наследуется от проекта. */
  lockCategory?: boolean
  onSubmit: (data: TaskFormData) => Promise<void>
  onCancel: () => void
  submitLabel?: string
}

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300'

export function TaskForm({
  initial, defaultAssignee, lockCategory = false, onSubmit, onCancel,
  submitLabel = 'Создать',
}: TaskFormProps) {
  const [form, setForm] = useState<TaskFormData>({
    title: initial?.title ?? '',
    description: initial?.description ?? null,
    status: initial?.status ?? 'todo',
    priority: initial?.priority ?? 'medium',
    category: initial?.category ?? 'personal',
    project_id: initial?.project_id ?? null,
    assignees: initial?.assignees ?? (defaultAssignee ? [defaultAssignee] : []),
    due_date: initial?.due_date ?? null,
    start_date: initial?.start_date ?? null,
    tags: initial?.tags ?? [],
    // Поля приглашения автозаполняются DB-триггером _auto_set_invite при INSERT.
    invited_by:    initial?.invited_by    ?? null,
    invite_status: initial?.invite_status ?? 'none',
  })
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof TaskFormData>(key: K, value: TaskFormData[K]) =>
    setForm(f => ({ ...f, [key]: value }))

  // Личное всегда у текущего пользователя. Если переключился из «семейного»
  // с двумя участниками — схлопываем в одного себя; пикер скрывается.
  useEffect(() => {
    if (form.category === 'family' || !defaultAssignee) return
    if (form.assignees.length === 1 && form.assignees[0] === defaultAssignee) return
    setForm(f => ({ ...f, assignees: [defaultAssignee] }))
  }, [form.category, form.assignees, defaultAssignee])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)
    try {
      await onSubmit(form)
    } finally {
      setSaving(false)
    }
  }

  const needsAssignee = form.category === 'family' && form.assignees.length === 0
  const setCategory = (category: Category) => {
    setForm(current => ({
      ...current,
      category,
      tags: (current.category === 'work') !== (category === 'work') ? [] : current.tags,
      project_id: category === current.category ? current.project_id : null,
    }))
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
            onChange={e => setCategory(e.target.value as Category)}
            disabled={lockCategory}
            className="min-w-0 w-full max-w-full disabled:cursor-default disabled:bg-gray-50 disabled:text-gray-500 dark:disabled:bg-gray-800"
          >
            {Object.entries(CATEGORIES).map(([key, value]) => (
              <option key={key} value={key}>{value.icon} {value.label}</option>
            ))}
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
              <p className="mt-0.5 text-xs text-red-500">Для семейных задач отметь хотя бы одного</p>
            )}
            {form.assignees.length > 1 && (
              <p className="mt-0.5 text-xs text-gray-400">Задача видна у обоих — в «Личное» у каждого</p>
            )}
          </div>
        )}
      </div>

      <div>
        <label className={LABEL_CLASS}>Теги</label>
        <TagPicker
          selected={form.tags}
          onChange={tags => set('tags', tags)}
          scope={form.category === 'work' ? 'work' : 'general'}
        />
      </div>

      <div>
        <label className={LABEL_CLASS}>Описание</label>
        <TextArea
          value={form.description ?? ''}
          onChange={e => set('description', e.target.value || null)}
          rows={3}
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
