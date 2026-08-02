'use client'

import {
  createContext, useCallback, useContext, useMemo, type ReactNode,
} from 'react'
import { useTable } from '@/lib/hooks/useTable'
import { mergeTagCatalog } from '@/lib/tagCatalog'
import type { Tag, TagScope } from '@/lib/types'

interface TagsContextValue {
  tags: Tag[]
  loading: boolean
  createTag: (input: { name: string; color: string; scope: TagScope }) => Promise<{ error: unknown }>
}

const TagsContext = createContext<TagsContextValue | null>(null)

export function TagsProvider({ children }: { children: ReactNode }) {
  const { items, loading, insert } = useTable<Tag>('tags', {
    orderBy: { column: 'name', ascending: true },
  })
  const tags = useMemo(() => mergeTagCatalog(items), [items])
  const createTag = useCallback(async (input: { name: string; color: string; scope: TagScope }) => {
    const now = new Date().toISOString()
    const optimistic: Tag = { ...input, id: crypto.randomUUID(), created_at: now }
    const result = await insert(input, optimistic, 'end')
    return { error: result.error }
  }, [insert])

  return (
    <TagsContext.Provider value={{ tags, loading, createTag }}>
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
