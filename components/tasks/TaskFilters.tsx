'use client'

import { useState } from 'react'
import { CATEGORIES, ASSIGNEES, type Category, type Assignee } from '@/lib/types'
import { useTags } from '@/lib/hooks/useTags'
import { TagChip } from '@/components/ui/TagChip'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ChoiceSheet } from '@/components/ui/ChoiceSheet'
import { TagManager } from '@/components/tags/TagManager'
import { uniqueTagsByName } from '@/lib/tagCatalog'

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
  const [tagsOpen, setTagsOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(false)

  const set = <K extends keyof TaskFilterState>(key: K, value: TaskFilterState[K]) =>
    onChange({ ...filters, [key]: value })

  const toggleTag = (tag: string) => {
    const tags = filters.tags.includes(tag)
      ? filters.tags.filter(t => t !== tag)
      : [...filters.tags, tag]
    set('tags', tags)
  }

  const handleCategoryChange = (cat: Category | 'all') => {
    const allowedScope = cat === 'all' ? null : cat
    const tags = allowedScope === null
      ? filters.tags
      : filters.tags.filter(name => allTags.some(tag => tag.name === name && tag.scope === allowedScope))
    // Личное, Рабочее и Все автоматически скоупятся на текущего пользователя.
    if (cat !== 'family') onChange({ ...filters, category: cat, assignee: 'all', tags })
    else onChange({ ...filters, category: cat, tags })
  }

  const isAutoScoped = filters.category !== 'family'
  const visibleTags = allTags.filter(tag =>
    filters.category === 'all' || tag.scope === filters.category,
  )
  const displayedTags = filters.category === 'all' ? uniqueTagsByName(visibleTags) : visibleTags
  const categoryLabel = filters.category === 'all'
    ? 'Все контексты'
    : CATEGORIES[filters.category].label

  return (
    <div className="flex flex-wrap items-center gap-2 py-3">
      <button
        type="button"
        onClick={() => setContextOpen(true)}
        aria-label="Контекст"
        className="flex h-12 items-center rounded-2xl border border-gray-200 bg-white px-4 text-base text-gray-700 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
      >
        {categoryLabel}
      </button>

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

      {displayedTags.length > 0 && (
        <button
          type="button"
          onClick={() => setTagsOpen(true)}
          className="flex h-12 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 text-base text-gray-700 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          Теги
          {filters.tags.length > 0 && (
            <span className="rounded-full bg-blue-100 px-1.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {filters.tags.length}
            </span>
          )}
        </button>
      )}

      <TagManager />

      <ChoiceSheet
        open={contextOpen}
        title="Контекст"
        value={filters.category}
        options={[
          { value: 'all', label: 'Все контексты' },
          ...Object.entries(CATEGORIES).map(([value, category]) => ({
            value: value as Category,
            label: category.label,
          })),
        ]}
        onChange={handleCategoryChange}
        onClose={() => setContextOpen(false)}
      />

      {tagsOpen && (
        <Modal onClose={() => setTagsOpen(false)} title="Теги" size="md" layer="confirm">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {displayedTags.map(tag => (
              <TagChip
                key={tag.id}
                name={tag.name}
                color={tag.color}
                size="md"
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
