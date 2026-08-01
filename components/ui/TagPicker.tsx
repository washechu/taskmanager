'use client'

import { useTags } from '@/lib/hooks/useTags'
import { TagChip } from './TagChip'
import type { TagScope } from '@/lib/types'

interface TagPickerProps {
  selected: string[]
  onChange: (tags: string[]) => void
  scope?: TagScope
}

export function TagPicker({ selected, onChange, scope = 'general' }: TagPickerProps) {
  const { tags } = useTags()
  const visibleTags = tags.filter(tag => tag.scope === scope)

  const toggle = (name: string) => {
    onChange(selected.includes(name) ? selected.filter(t => t !== name) : [...selected, name])
  }

  return (
    <div className="flex flex-wrap gap-2">
      {visibleTags.map(tag => (
        <TagChip
          key={tag.id}
          name={tag.name}
          color={tag.color}
          size="md"
          selected={selected.includes(tag.name)}
          onClick={() => toggle(tag.name)}
        />
      ))}
    </div>
  )
}
