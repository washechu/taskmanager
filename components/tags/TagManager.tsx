'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { TagChip } from '@/components/ui/TagChip'
import { useTelegram } from '@/components/telegram/TelegramProvider'
import { useTags } from '@/lib/hooks/useTags'
import {
  CATEGORIES, TAG_COLORS,
  type Category, type Tag, type TagScope,
} from '@/lib/types'

const CONTEXTS: TagScope[] = ['personal', 'family', 'work']
const COLOR_KEYS = Object.keys(TAG_COLORS)

interface TagManagerProps {
  open: boolean
  category: Category | 'all'
  selected: string[]
  onChange: (tags: string[]) => void
  onClose: () => void
}

/**
 * Единое окно тегов: фильтрация доступна везде, а создание и удаление —
 * только в обычной web-версии. Для «Всех контекстов» каталог переключается
 * вкладками, чтобы одноимённые теги удалялись из выбранного контекста.
 */
export function TagManager({ open, category, selected, onChange, onClose }: TagManagerProps) {
  const { isTelegram, initialized } = useTelegram()
  const { tags, loading, createTag, deleteTag } = useTags()
  const [scope, setScope] = useState<TagScope>(category === 'all' ? 'personal' : category)
  const [mode, setMode] = useState<'filter' | 'create' | 'manage'>('filter')
  const [name, setName] = useState('')
  const [color, setColor] = useState('blue')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (category !== 'all') setScope(category)
    setMode('filter')
    setName('')
    setPendingDelete(null)
    setError(null)
  }, [open, category])

  if (!open) return null

  const canManage = initialized && !isTelegram
  const scopedTags = tags.filter(tag => tag.scope === scope)

  const toggleTag = (tagName: string) => {
    onChange(selected.includes(tagName)
      ? selected.filter(value => value !== tagName)
      : [...selected, tagName])
  }

  const addTag = async () => {
    const cleanName = name.trim()
    if (!cleanName || saving) return
    if (tags.some(tag => tag.scope === scope && tag.name.localeCompare(cleanName, 'ru', { sensitivity: 'base' }) === 0)) {
      setError('Тег с таким названием уже есть в этом контексте.')
      return
    }

    setSaving(true)
    setError(null)
    const result = await createTag({ name: cleanName, color, scope })
    setSaving(false)
    if (result.error) {
      setError('Не удалось создать тег. Попробуй ещё раз.')
      return
    }
    setName('')
    setMode('filter')
  }

  const confirmDelete = async () => {
    if (!pendingDelete || saving) return
    const deleting = pendingDelete
    setSaving(true)
    setError(null)
    const result = await deleteTag(deleting)
    setSaving(false)
    if (result.error) {
      setError('Не удалось удалить тег. Попробуй ещё раз.')
      return
    }

    const sameNameStillVisible = tags.some(tag =>
      tag.id !== deleting.id
      && tag.name === deleting.name
      && (category === 'all' || tag.scope === category),
    )
    if (!sameNameStillVisible && selected.includes(deleting.name)) {
      onChange(selected.filter(value => value !== deleting.name))
    }
    setPendingDelete(null)
  }

  const switchScope = (next: TagScope) => {
    setScope(next)
    setMode('filter')
    setName('')
    setPendingDelete(null)
    setError(null)
  }

  return (
    <Modal onClose={onClose} title="Теги" size="md">
      <div className="space-y-4">
        {category === 'all' && (
          <SegmentedControl
            fullWidth
            value={scope}
            onChange={switchScope}
            ariaLabel="Контекст тегов"
            options={CONTEXTS.map(value => ({ value, label: CATEGORIES[value].label }))}
          />
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {mode === 'manage' ? 'Нажми ✕ у ненужного тега' : `Фильтр · ${CATEGORIES[scope].label}`}
          </p>
          <div className="flex items-center gap-3 text-xs">
            {selected.length > 0 && mode === 'filter' && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-blue-600 hover:underline dark:text-blue-400"
              >
                Сбросить
              </button>
            )}
            {canManage && scopedTags.length > 0 && mode !== 'create' && (
              <button
                type="button"
                onClick={() => { setMode(mode === 'manage' ? 'filter' : 'manage'); setPendingDelete(null); setError(null) }}
                className="text-gray-500 hover:underline dark:text-gray-400"
              >
                {mode === 'manage' ? 'Готово' : 'Изменить'}
              </button>
            )}
          </div>
        </div>

        <div className="flex min-h-10 flex-wrap gap-2">
          {scopedTags.map(tag => (
            <TagChip
              key={tag.id}
              name={tag.name}
              color={tag.color}
              size="md"
              selected={mode !== 'manage' && selected.includes(tag.name)}
              onClick={mode === 'manage' ? undefined : () => toggleTag(tag.name)}
              onRemove={mode === 'manage' ? () => { setPendingDelete(tag); setError(null) } : undefined}
            />
          ))}
          {scopedTags.length === 0 && (
            <span className="text-sm text-gray-400">
              {loading ? 'Загрузка тегов…' : 'В этом контексте пока нет тегов'}
            </span>
          )}
        </div>

        {pendingDelete && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/40">
            <p className="text-sm text-red-700 dark:text-red-300">
              Удалить «{pendingDelete.name}»? Тег исчезнет у задач в контексте «{CATEGORIES[pendingDelete.scope].label}».
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="destructive" onClick={() => void confirmDelete()} disabled={saving}>
                {saving ? 'Удаление…' : 'Удалить'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setPendingDelete(null)} disabled={saving}>
                Отмена
              </Button>
            </div>
          </div>
        )}

        {canManage && mode !== 'manage' && (
          <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
            {mode === 'filter' ? (
              <button
                type="button"
                onClick={() => { setMode('create'); setError(null) }}
                className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                + Новый тег
              </button>
            ) : (
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
                <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                  Новый тег · {CATEGORIES[scope].label}
                </label>
                <div className="flex gap-2">
                  <Input
                    autoFocus
                    value={name}
                    onChange={event => { setName(event.target.value); setError(null) }}
                    onKeyDown={event => {
                      if (event.key === 'Enter') { event.preventDefault(); void addTag() }
                      if (event.key === 'Escape') { event.preventDefault(); setMode('filter'); setName('') }
                    }}
                    placeholder="Например, 📚 Учёба"
                    maxLength={40}
                  />
                  <Button type="button" onClick={() => void addTag()} disabled={!name.trim() || saving}>
                    {saving ? '…' : 'Добавить'}
                  </Button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2" aria-label="Цвет тега">
                  {COLOR_KEYS.map(key => {
                    const palette = TAG_COLORS[key]
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setColor(key)}
                        title={palette.label}
                        aria-label={palette.label}
                        aria-pressed={color === key}
                        className={`h-8 w-8 rounded-full ${palette.bg} outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          color === key ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-900' : ''
                        }`}
                      />
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => { setMode('filter'); setName(''); setError(null) }}
                  className="mt-3 text-xs text-gray-500 hover:underline dark:text-gray-400"
                >
                  Отмена
                </button>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </Modal>
  )
}
