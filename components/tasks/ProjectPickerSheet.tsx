'use client'

import { useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import type { Assignee, Category, Project } from '@/lib/types'

interface ProjectPickerSheetProps {
  open: boolean
  projects: Project[]
  value: string | null
  category: Category
  currentUser: Assignee
  onChange: (projectId: string | null) => void
  onClose: () => void
}

export function ProjectPickerSheet({
  open, projects, value, category, currentUser, onChange, onClose,
}: ProjectPickerSheetProps) {
  const [query, setQuery] = useState('')
  const visibleProjects = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('ru')
    return projects
      .filter(project => project.category === category)
      .filter(project => project.id === value || project.assignees.length === 0 || project.assignees.includes(currentUser))
      .filter(project => project.id === value || (project.status !== 'done' && project.status !== 'cancelled'))
      .filter(project => !normalized || project.title.toLocaleLowerCase('ru').includes(normalized))
      .sort((a, b) => a.title.localeCompare(b.title, 'ru'))
  }, [projects, category, currentUser, query, value])

  if (!open) return null

  const close = () => {
    setQuery('')
    onClose()
  }

  const select = (projectId: string | null) => {
    onChange(projectId)
    close()
  }

  return (
    <Modal onClose={close} title="Проект" size="md" layer="confirm">
      <div className="space-y-3">
        <Input
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Найти проект…"
          aria-label="Найти проект"
          className="h-12 rounded-2xl"
        />
        <div className="grid gap-2">
          <ProjectOption
            label="Без проекта"
            selected={value === null}
            onClick={() => select(null)}
          />
          {visibleProjects.map(project => (
            <ProjectOption
              key={project.id}
              label={project.title}
              selected={value === project.id}
              onClick={() => select(project.id)}
            />
          ))}
        </div>
        {visibleProjects.length === 0 && query && (
          <p className="py-3 text-center text-sm text-gray-400">Ничего не найдено</p>
        )}
      </div>
    </Modal>
  )
}

function ProjectOption({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-12 rounded-2xl border px-4 py-3 text-left text-base font-medium transition-colors [overflow-wrap:anywhere] ${
        selected
          ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
          : 'border-gray-200 bg-white text-gray-900 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
      }`}
    >
      {label}
    </button>
  )
}
