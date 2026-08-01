'use client'

import { Modal } from './Modal'

export interface ChoiceOption<T extends string> {
  value: T
  label: string
  description?: string
}

export function ChoiceSheet<T extends string>({
  open,
  title,
  value,
  options,
  onChange,
  onClose,
}: {
  open: boolean
  title: string
  value: T
  options: ChoiceOption<T>[]
  onChange: (value: T) => void
  onClose: () => void
}) {
  if (!open) return null

  return (
    <Modal onClose={onClose} title={title} size="md" layer="confirm">
      <div className="grid gap-2">
        {options.map(option => {
          const selected = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => { onChange(option.value); onClose() }}
              className={`min-h-12 rounded-2xl border px-4 py-3 text-left transition-colors ${
                selected
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-gray-200 bg-white text-gray-900 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <span className="block text-base font-medium">{option.label}</span>
              {option.description && (
                <span className="mt-0.5 block text-sm text-gray-400">{option.description}</span>
              )}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
