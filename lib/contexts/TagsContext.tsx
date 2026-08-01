'use client'

import {
  createContext, useContext, type ReactNode,
} from 'react'
import { FIXED_TAGS, type Tag } from '@/lib/types'

/** Фиксированный каталог тегов без сетевого запроса и CRUD в интерфейсе. */
interface TagsContextValue {
  tags:      Tag[]
  loading:   boolean
}

const TagsContext = createContext<TagsContextValue | null>(null)

export function TagsProvider({ children }: { children: ReactNode }) {
  return (
    <TagsContext.Provider value={{ tags: FIXED_TAGS, loading: false }}>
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
