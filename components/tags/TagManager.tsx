'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { TagChip } from '@/components/ui/TagChip'
import { useTelegram } from '@/components/telegram/TelegramProvider'
import { useTags } from '@/lib/hooks/useTags'
import { CATEGORIES, TAG_COLORS, type TagScope } from '@/lib/types'

const CONTEXTS: TagScope[] = ['personal', 'family', 'work']
const COLOR_KEYS = Object.keys(TAG_COLORS)

export function TagManager() {
  const { isTelegram, initialized } = useTelegram()
  const { tags, createTag } = useTags()
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState<TagScope>('personal')
  const [name, setName] = useState('')
  const [color, setColor] = useState('blue')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // В Telegram Mini App каталог доступен для выбора, но управление скрыто.
  if (!initialized || isTelegram) return null

  const scopedTags = tags.filter(tag => tag.scope === scope)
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
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-12 items-center rounded-2xl border border-gray-200 bg-white px-4 text-base text-gray-700 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
      >
        + Тег
      </button>

      {open && (
        <Modal onClose={() => setOpen(false)} title="Управление тегами" size="md" layer="confirm">
          <div className="space-y-5">
            <SegmentedControl
              fullWidth
              value={scope}
              onChange={value => { setScope(value); setError(null) }}
              ariaLabel="Контекст тега"
              options={CONTEXTS.map(value => ({ value, label: CATEGORIES[value].label }))}
            />

            <div>
              <p className="mb-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                Теги контекста
              </p>
              <div className="flex min-h-10 flex-wrap gap-2">
                {scopedTags.map(tag => (
                  <TagChip key={tag.id} name={tag.name} color={tag.color} size="sm" />
                ))}
                {scopedTags.length === 0 && (
                  <span className="text-sm text-gray-400">Пока нет тегов</span>
                )}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Новый тег
              </label>
              <Input
                value={name}
                onChange={event => { setName(event.target.value); setError(null) }}
                placeholder="Например, 📚 Учёба"
                maxLength={40}
              />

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
                      className={`h-10 w-10 rounded-full ${palette.bg} outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        color === key ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-900' : ''
                      }`}
                    />
                  )
                })}
              </div>

              <p className="mt-3 text-xs text-gray-400">
                Тег будет доступен только в контексте «{CATEGORIES[scope].label}».
              </p>
              {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

              <div className="mt-4 flex justify-end">
                <Button type="button" onClick={() => void addTag()} disabled={!name.trim() || saving}>
                  {saving ? 'Добавление…' : 'Добавить тег'}
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
