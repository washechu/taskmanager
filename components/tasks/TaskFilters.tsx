'use client'

import { useState } from 'react'
import { CATEGORIES, ASSIGNEES, type Category, type Assignee } from '@/lib/types'
import { useTags } from '@/lib/hooks/useTags'
import { TagChip } from '@/components/ui/TagChip'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'

export interface TaskFilterState {
  category: Category | 'all'
  assignee: Assignee | 'all'
  tags: string[]
}

interface TaskFiltersProps {
  filters: TaskFilterState
  /** Current user's assignee — when category=personal, tasks auto-scope to this person */
  currentUserAssignee?: Assignee | null
  onChange: (filters: TaskFilterState) => void
}

const LABEL_CLASS = 'text-[11px] uppercase tracking-wide text-gray-400 dark:text-gray-500'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-1.5">
      <span className={LABEL_CLASS}>{label}</span>
      {children}
    </label>
  )
}

export function TaskFilters({ filters, onChange }: TaskFiltersProps) {
  const { tags: allTags } = useTags()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const set = <K extends keyof TaskFilterState>(key: K, value: TaskFilterState[K]) =>
    onChange({ ...filters, [key]: value })

  const toggleTag = (tag: string) => {
    const tags = filters.tags.includes(tag)
      ? filters.tags.filter(t => t !== tag)
      : [...filters.tags, tag]
    set('tags', tags)
  }

  const handleCategoryChange = (cat: Category | 'all') => {
    const allowedScope = cat === 'work' ? 'work' : cat === 'all' ? null : 'general'
    const tags = allowedScope === null
      ? filters.tags
      : filters.tags.filter(name => allTags.some(tag => tag.name === name && tag.scope === allowedScope))
    // Личное, Рабочее и Все автоматически скоупятся на текущего пользователя.
    if (cat !== 'family') onChange({ ...filters, category: cat, assignee: 'all', tags })
    else onChange({ ...filters, category: cat, tags })
  }

  const isAutoScoped = filters.category !== 'family'
  const visibleTags = allTags.filter(tag =>
    filters.category === 'all'
      ? true
      : tag.scope === (filters.category === 'work' ? 'work' : 'general'),
  )

  return (
    <div className="flex flex-wrap items-center gap-2 py-3">
      <Select
        value={filters.category}
        onChange={event => handleCategoryChange(event.target.value as Category | 'all')}
        aria-label="Контекст"
      >
        <option value="all">Все контексты</option>
        {Object.entries(CATEGORIES).map(([key, value]) => (
          <option key={key} value={key}>{value.icon} {value.label}</option>
        ))}
      </Select>

      {!isAutoScoped && (
        <Field label="Участник">
          <Select value={filters.assignee} onChange={e => set('assignee', e.target.value as Assignee | 'all')}>
            <option value="all">Все</option>
            {Object.entries(ASSIGNEES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </Field>
      )}

      {visibleTags.length > 0 && (
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
        >
          Фильтры
          {filters.tags.length > 0 && (
            <span className="rounded-full bg-blue-100 px-1.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {filters.tags.length}
            </span>
          )}
        </button>
      )}

      {filtersOpen && (
        <Modal onClose={() => setFiltersOpen(false)} title="Фильтры" size="sm">
          <div className="space-y-3">
            <p className={LABEL_CLASS}>Теги</p>
            <div className="flex flex-wrap gap-1.5">
              {visibleTags.map(tag => (
              <TagChip
                key={tag.id}
                name={tag.name}
                color={tag.color}
                selected={filters.tags.includes(tag.name)}
                onClick={() => toggleTag(tag.name)}
              />
              ))}
            </div>
            {filters.tags.length > 0 && (
              <button
                type="button"
                onClick={() => set('tags', [])}
                className="text-sm text-blue-600 dark:text-blue-400"
              >
                Сбросить теги
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

export function applyTaskFilters<T extends { category: string; assignees: string[]; tags: string[]; created_at: string }>(
  tasks: T[],
  filters: TaskFilterState,
  currentUserAssignee?: Assignee | null,
): T[] {
  // Личное и Все авто-скоупятся на текущего пользователя.
  // Семейное — assignee из явного селекта (по умолчанию 'all').
  const effectiveAssignee: string | 'all' =
    filters.category !== 'family' && currentUserAssignee
      ? currentUserAssignee
      : filters.assignee

  return tasks
    .filter(task => {
      if (filters.category !== 'all' && task.category !== filters.category) return false

      if (effectiveAssignee !== 'all') {
        // Личные задачи без ответственного считаем своими (loose personal).
        // Семейные без ответственного — нет (ответственного никто не взял).
        if (task.category === 'personal' || task.category === 'work') {
          if (task.assignees.length > 0 && !task.assignees.includes(effectiveAssignee)) return false
        } else {
          if (!task.assignees.includes(effectiveAssignee)) return false
        }
      }

      if (filters.tags.length > 0 && !filters.tags.every(t => task.tags.includes(t))) return false
      return true
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}
