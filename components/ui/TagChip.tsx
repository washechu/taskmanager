import { TAG_COLORS, type Tag, type TagScope } from '@/lib/types'

interface TagChipProps {
  name: string
  color?: string
  tags?: Tag[]
  scope?: TagScope
  size?: 'xs' | 'sm' | 'md'
  selected?: boolean
  onClick?: () => void
}

/**
 * Renders a colored tag chip. If `color` is not provided, looks up the
 * color from the `tags` array by name (so consumers can just pass the
 * name string for tags stored on tasks).
 */
export function TagChip({ name, color, tags, scope, size = 'xs', selected, onClick }: TagChipProps) {
  const resolvedColor = color ?? tags?.find(t => t.name === name && (!scope || t.scope === scope))?.color ?? 'gray'
  const c = TAG_COLORS[resolvedColor] ?? TAG_COLORS.gray
  const sizeClass = size === 'xs'
    ? 'px-2.5 py-1 text-xs'
    : size === 'sm'
      ? 'px-3 py-1.5 text-sm'
      : 'min-h-10 px-3.5 py-2 text-base'

  const className = `inline-flex items-center gap-1 rounded-full ${sizeClass} ${c.bg} ${c.text} ${
    selected ? 'ring-2 ring-offset-1 ring-blue-500 dark:ring-offset-gray-900' : ''
  } ${onClick ? 'cursor-pointer outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-blue-500' : ''}`

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} aria-pressed={selected}>
        {name}
      </button>
    )
  }

  return (
    <span className={className}>
      {name}
    </span>
  )
}
