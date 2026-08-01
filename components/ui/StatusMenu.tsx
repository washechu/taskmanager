'use client'

import { useState } from 'react'
import { ChoiceSheet } from './ChoiceSheet'
import { STATUSES, STATUS_ORDER, type Status } from '@/lib/types'

const colorMap: Record<string, string> = {
  gray:   'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200',
  blue:   'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  yellow: 'bg-yellow-200 text-yellow-800 dark:bg-yellow-900/70 dark:text-yellow-200',
  green:  'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  orange: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  slate:  'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
}

interface StatusMenuProps {
  value: Status
  onChange: (status: Status) => void
}

/** Крупный статус-бейдж, который открывает единый нижний селектор. */
export function StatusMenu({ value, onChange }: StatusMenuProps) {
  const [open, setOpen] = useState(false)
  const { label, color } = STATUSES[value]

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`inline-flex h-10 items-center rounded-full px-3.5 text-sm font-medium outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-blue-500 ${colorMap[color]}`}
      >
        {label}
      </button>
      <ChoiceSheet
        open={open}
        title="Статус"
        value={value}
        options={STATUS_ORDER.map(status => ({ value: status, label: STATUSES[status].label }))}
        onChange={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
