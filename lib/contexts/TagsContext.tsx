'use client'

import {
  createContext, useCallback, useContext, useMemo, type ReactNode,
} from 'react'
import { useTable } from '@/lib/hooks/useTable'
import { normalizeTagCatalog } from '@/lib/tagCatalog'
import type { Tag, TagScope } from '@/lib/types'

interface TagsContextValue {
  tags: Tag[]
  loading: boolean
  createTag: (input: { name: string; color: string; scope: TagScope }) => Promise<{ error: unknown }>
  deleteTag: (tag: Tag) => Promise<{ error: unknown }>
}

const TagsContext = createContext<TagsContextValue | null>(null)

export function TagsProvider({ children }: { children: ReactNode }) {
  const { items, loading, insert, supabase, setItems, fetchAll } = useTable<Tag>('tags', {
    orderBy: { column: 'name', ascending: true },
  })
  // После м.039 БД — источник истины. Встроенный fallback не используем:
  // иначе удалённые пользователем теги появлялись бы снова.
  const tags = useMemo(() => normalizeTagCatalog(items), [items])
  const createTag = useCallback(async (input: { name: string; color: string; scope: TagScope }) => {
    const now = new Date().toISOString()
    const optimistic: Tag = { ...input, id: crypto.randomUUID(), created_at: now }
    const result = await insert(input, optimistic, 'end')
    return { error: result.error }
  }, [insert])
  const deleteTag = useCallback(async (tag: Tag) => {
    setItems(previous => previous.filter(item => item.id !== tag.id))
    const { error } = await supabase.rpc('delete_tag_and_unlink', { p_tag_id: tag.id })
    if (error) await fetchAll()
    return { error }
  }, [supabase, setItems, fetchAll])

  return (
    <TagsContext.Provider value={{ tags, loading, createTag, deleteTag }}>
      {children}
    </TagsContext.Provider>
  )
}

export function useTagsContext(): TagsContextValue {
  const ctx = useContext(TagsContext)
  if (!ctx) {
    throw new Error('useTags() must be used inside <TagsProvider> (см. app/(app)/layout.tsx)')
  }
  return ctx
}
