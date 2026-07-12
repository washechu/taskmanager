'use client'

import { useEffect, useRef, useState } from 'react'
import { buildQuickTask, type NewTask } from '@/lib/quickTask'
import type { Assignee } from '@/lib/types'

interface QuickAddTaskProps {
  assignee?: Assignee | null
  dueDate: string | null
  placeholder: string
  onCreate: (task: NewTask) => Promise<{ error: unknown }>
}

export function QuickAddTask({ assignee, dueDate, placeholder, onCreate }: QuickAddTaskProps) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [state, setState] = useState<'idle' | 'success' | 'error'>('idle')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (state !== 'success') return
    const timer = setTimeout(() => setState('idle'), 1800)
    return () => clearTimeout(timer)
  }, [state])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim() || saving) return

    setSaving(true)
    setState('idle')
    try {
      const result = await onCreate(buildQuickTask(title, assignee, dueDate))
      if (result.error) {
        setState('error')
        return
      }

      setTitle('')
      setState('success')
    } catch {
      setState('error')
    } finally {
      setSaving(false)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }

  return (
    <div>
      <form
        onSubmit={submit}
        className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 dark:border-gray-800 dark:bg-gray-900 dark:focus-within:border-blue-600 dark:focus-within:ring-blue-950"
      >
        <span aria-hidden className="pl-1 text-lg text-gray-400">+</span>
        <input
          ref={inputRef}
          value={title}
          onChange={event => {
            setTitle(event.target.value)
            if (state === 'error') setState('idle')
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          disabled={saving}
          className="h-9 min-w-0 flex-1 bg-transparent px-1 text-sm text-gray-900 outline-none placeholder:text-gray-400 disabled:opacity-60 dark:text-gray-100"
        />
        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="h-9 shrink-0 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-default disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-gray-800 dark:disabled:text-gray-600"
        >
          {saving ? '…' : 'Добавить'}
        </button>
      </form>
      <div aria-live="polite" className="mt-1 min-h-4 px-2 text-xs">
        {state === 'success' && <span className="text-green-600 dark:text-green-400">✓ Задача добавлена</span>}
        {state === 'error' && <span className="text-red-500">Не удалось добавить. Повтори ещё раз.</span>}
      </div>
    </div>
  )
}
