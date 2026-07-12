'use client'

import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import {
  STATUSES, PRIORITIES, CATEGORIES, STATUS_ORDER, WEEKDAYS,
  type Task, type Status, type Priority, type Category, type Assignee,
  type RecurrenceInput, type RecurrenceScheduleType,
} from '@/lib/types'
import type { Project } from '@/lib/types'
import { TagPicker } from '@/components/ui/TagPicker'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TextArea } from '@/components/ui/TextArea'
import { DateInput } from '@/components/ui/DateInput'
import { AssigneePicker } from '@/components/ui/AssigneePicker'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { recurrenceDates, validateRecurrence } from '@/lib/recurrence'

type TaskFormData = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>

interface TaskFormProps {
  initial?: Partial<TaskFormData>
  projects: Project[]
  defaultAssignee?: Assignee | null
  onSubmit: (data: TaskFormData, recurrence?: RecurrenceInput) => Promise<void>
  onCancel: () => void
  submitLabel?: string
  allowRecurrence?: boolean
}

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300'

export function TaskForm({
  initial, projects, defaultAssignee, onSubmit, onCancel,
  submitLabel = 'Создать', allowRecurrence = false,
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
  const [repeat, setRepeat] = useState(false)
  const [recurrence, setRecurrence] = useState<RecurrenceInput>({
    schedule_type: 'weekdays',
    weekdays: [],
    monthdays: [],
    starts_on: initial?.due_date ?? format(new Date(), 'yyyy-MM-dd'),
    ends_on: null,
  })

  const set = <K extends keyof TaskFormData>(key: K, value: TaskFormData[K]) =>
    setForm(f => ({ ...f, [key]: value }))

  // Личное всегда у текущего пользователя. Если переключился из «семейного»
  // с двумя участниками — схлопываем в одного себя; пикер скрывается.
  useEffect(() => {
    if (form.category !== 'personal' || !defaultAssignee) return
    if (form.assignees.length === 1 && form.assignees[0] === defaultAssignee) return
    setForm(f => ({ ...f, assignees: [defaultAssignee] }))
  }, [form.category, form.assignees, defaultAssignee])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || recurrenceError) return
    setSaving(true)
    try {
      await onSubmit(form, repeat ? recurrence : undefined)
    } finally {
      setSaving(false)
    }
  }

  const needsAssignee = form.category === 'family' && form.assignees.length === 0
  const recurrenceError = repeat ? validateRecurrence(recurrence) : null
  const occurrenceCount = repeat && !recurrenceError ? recurrenceDates(recurrence).length : 0

  const toggleRepeat = () => {
    setRepeat(value => !value)
    if (!repeat) setForm(value => ({ ...value, category: 'personal', due_date: null }))
  }

  const toggleRecurrenceDay = (field: 'weekdays' | 'monthdays', day: number) => {
    setRecurrence(value => ({
      ...value,
      [field]: value[field].includes(day)
        ? value[field].filter(item => item !== day)
        : [...value[field], day].sort((a, b) => a - b),
    }))
  }

  // Список проектов для привязки скоупится так же, как страница «Проекты»:
  // личные (мои или ничьи) + семейные, где я участник. Чужие личные не показываем.
  // Уже выбранный проект остаётся в списке всегда (чтобы edit не «терял» привязку).
  const visibleProjects = useMemo(() => {
    if (!defaultAssignee) return projects // email не распознан → fallback: показываем всё
    return projects.filter(p => {
      if (p.id === form.project_id) return true
      if (p.category === 'family') return p.assignees.includes(defaultAssignee)
      return p.assignees.length === 0 || p.assignees.includes(defaultAssignee)
    })
  }, [projects, defaultAssignee, form.project_id])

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

      {allowRecurrence && (
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-gray-200 p-3 dark:border-gray-700">
          <span>
            <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">🔁 Повторять</span>
            <span className="block text-xs text-gray-400">Создавать отдельные занятия в календаре</span>
          </span>
          <input type="checkbox" checked={repeat} onChange={toggleRepeat} className="h-5 w-5 accent-blue-600" />
        </label>
      )}

      <div className="grid grid-cols-2 gap-3">
        {!repeat && <div>
          <label className={LABEL_CLASS}>Статус</label>
          <Select value={form.status} onChange={e => set('status', e.target.value as Status)} className="w-full">
            {STATUS_ORDER.map(s => (
              <option key={s} value={s}>{STATUSES[s].label}</option>
            ))}
          </Select>
        </div>}

        <div>
          <label className={LABEL_CLASS}>Приоритет</label>
          <Select value={form.priority} onChange={e => set('priority', e.target.value as Priority)} className="w-full">
            {Object.entries(PRIORITIES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </div>

        {!repeat && <div>
          <label className={LABEL_CLASS}>Категория</label>
          <Select value={form.category} onChange={e => set('category', e.target.value as Category)} className="w-full">
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </div>}

        {!repeat && <div>
          <label className={LABEL_CLASS}>Дедлайн</label>
          <DateInput
            value={form.due_date ?? ''}
            onChange={v => set('due_date', v || null)}
          />
        </div>}

        {form.category === 'family' && (
          <div className="col-span-2">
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

      {repeat && (
        <div className="space-y-4 rounded-xl bg-blue-50/70 p-3 dark:bg-blue-950/30">
          <div>
            <label className={LABEL_CLASS}>Расписание</label>
            <SegmentedControl
              variant="filter"
              fullWidth
              value={recurrence.schedule_type}
              onChange={(value: RecurrenceScheduleType) => setRecurrence(current => ({ ...current, schedule_type: value }))}
              ariaLabel="Расписание повторения"
              options={[
                { value: 'daily' as const, label: 'Ежедневно' },
                { value: 'weekdays' as const, label: 'Неделя' },
                { value: 'monthdays' as const, label: 'Месяц' },
              ]}
            />
          </div>

          {recurrence.schedule_type === 'weekdays' && (
            <div>
              <label className={LABEL_CLASS}>Дни недели</label>
              <div className="flex gap-1.5">
                {WEEKDAYS.map(day => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleRecurrenceDay('weekdays', day.value)}
                    className={`h-10 flex-1 rounded-lg text-xs font-medium ${recurrence.weekdays.includes(day.value)
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}
                  >
                    {day.short}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recurrence.schedule_type === 'monthdays' && (
            <div>
              <label className={LABEL_CLASS}>Числа месяца</label>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: 31 }, (_, index) => index + 1).map(day => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleRecurrenceDay('monthdays', day)}
                    className={`h-9 rounded-lg text-xs font-medium ${recurrence.monthdays.includes(day)
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Начало *</label>
              <DateInput
                min={format(new Date(), 'yyyy-MM-dd')}
                value={recurrence.starts_on}
                onChange={value => setRecurrence(current => ({ ...current, starts_on: value }))}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Окончание</label>
              <DateInput value={recurrence.ends_on ?? ''} onChange={value => setRecurrence(current => ({ ...current, ends_on: value || null }))} />
            </div>
          </div>
          {recurrenceError && <p className="text-xs text-red-500">{recurrenceError}</p>}
          <p className="text-xs text-gray-400">
            {occurrenceCount > 0 && <><b>{occurrenceCount}</b> занятий на первые 8 недель. </>}
            Пропущенные останутся просроченными.
          </p>
        </div>
      )}

      <div>
        <label className={LABEL_CLASS}>Проект</label>
        <Select
          value={form.project_id ?? ''}
          onChange={e => set('project_id', e.target.value || null)}
          className="w-full"
        >
          <option value="">Без проекта</option>
          {visibleProjects.map(p => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </Select>
      </div>

      <div>
        <label className={LABEL_CLASS}>Теги</label>
        <TagPicker selected={form.tags} onChange={tags => set('tags', tags)} />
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
        <Button type="submit" disabled={saving || !form.title.trim() || !!recurrenceError}>
          {saving ? 'Сохранение...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
