'use client'

import { useState } from 'react'
import { format, getISODay, parseISO } from 'date-fns'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import {
  WEEKDAYS,
  type RecurrenceInput,
  type RecurrenceScheduleType,
} from '@/lib/types'
import { validateRecurrence } from '@/lib/recurrence'

interface RecurrenceSetupProps {
  initialDueDate?: string | null
  onSubmit: (recurrence: RecurrenceInput) => Promise<void>
  onCancel: () => void
}

export function RecurrenceSetup({ initialDueDate, onSubmit, onCancel }: RecurrenceSetupProps) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const seedDate = initialDueDate && initialDueDate >= today ? parseISO(initialDueDate) : new Date()
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [recurrence, setRecurrence] = useState<RecurrenceInput>({
    schedule_type: 'weekdays',
    weekdays: [getISODay(seedDate)],
    monthdays: [],
    starts_on: format(seedDate, 'yyyy-MM-dd'),
    ends_on: null,
  })

  const setSchedule = (scheduleType: RecurrenceScheduleType) => {
    setRecurrence(current => ({
      ...current,
      schedule_type: scheduleType,
      weekdays: scheduleType === 'weekdays' && current.weekdays.length === 0
        ? [new Date().getDay() || 7]
        : current.weekdays,
      monthdays: scheduleType === 'monthdays' && current.monthdays.length === 0
        ? [seedDate.getDate()]
        : current.monthdays,
    }))
  }

  const toggleDay = (field: 'weekdays' | 'monthdays', day: number) => {
    setRecurrence(current => ({
      ...current,
      [field]: current[field].includes(day)
        ? current[field].filter(value => value !== day)
        : [...current[field], day].sort((a, b) => a - b),
    }))
  }

  const error = validateRecurrence(recurrence)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (error || saving) return
    setSaving(true)
    setSubmitError(null)
    try {
      await onSubmit(recurrence)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Не удалось сохранить повторение')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <SegmentedControl
        variant="view"
        fullWidth
        value={recurrence.schedule_type}
        onChange={setSchedule}
        ariaLabel="Расписание повторения"
        options={[
          { value: 'daily' as const, label: 'Каждый день' },
          { value: 'weekdays' as const, label: 'По дням' },
          { value: 'monthdays' as const, label: 'По числам' },
        ]}
      />

      {recurrence.schedule_type === 'weekdays' && (
        <div className="flex gap-1.5">
          {WEEKDAYS.map(day => (
            <button
              key={day.value}
              type="button"
              onClick={() => toggleDay('weekdays', day.value)}
              className={`h-10 flex-1 rounded-lg text-xs font-medium ${recurrence.weekdays.includes(day.value)
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}
            >
              {day.short}
            </button>
          ))}
        </div>
      )}

      {recurrence.schedule_type === 'monthdays' && (
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 31 }, (_, index) => index + 1).map(day => (
            <button
              key={day}
              type="button"
              onClick={() => toggleDay('monthdays', day)}
              className={`h-9 rounded-lg text-xs font-medium ${recurrence.monthdays.includes(day)
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}
            >
              {day}
            </button>
          ))}
        </div>
      )}

      {submitError && <p className="text-sm text-red-600 dark:text-red-400">{submitError}</p>}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button>
        <Button type="submit" disabled={saving || !!error}>
          {saving ? 'Сохранение…' : 'Сделать регулярной'}
        </Button>
      </div>
    </form>
  )
}
