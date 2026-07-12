import { addDays, eachDayOfInterval, format, getISODay, parseISO } from 'date-fns'
import type { RecurrenceInput, Task } from './types'

export function validateRecurrence(input: RecurrenceInput, today = format(new Date(), 'yyyy-MM-dd')): string | null {
  if (!input.starts_on) return 'Укажи дату начала'
  if (input.starts_on < today) return 'Дата начала не может быть в прошлом'
  if (input.ends_on && input.ends_on < input.starts_on) return 'Дата окончания раньше даты начала'
  if (input.schedule_type === 'weekdays' && input.weekdays.length === 0) return 'Выбери хотя бы один день недели'
  if (input.schedule_type === 'monthdays' && input.monthdays.length === 0) return 'Выбери хотя бы одно число месяца'
  return null
}

/** Даты, которые будут созданы SQL-генератором на первом горизонте. */
export function recurrenceDates(input: RecurrenceInput, horizonDays = 55): string[] {
  if (validateRecurrence(input, input.starts_on)) return []
  const start = parseISO(input.starts_on)
  const horizon = addDays(new Date(), horizonDays)
  const end = input.ends_on && parseISO(input.ends_on) < horizon ? parseISO(input.ends_on) : horizon
  if (end < start) return []

  return eachDayOfInterval({ start, end })
    .filter(day => {
      if (input.schedule_type === 'daily') return true
      if (input.schedule_type === 'weekdays') return input.weekdays.includes(getISODay(day))
      return input.monthdays.includes(day.getDate())
    })
    .map(day => format(day, 'yyyy-MM-dd'))
}

/** Будущий экземпляр серии: нужен в календаре, но ещё не должен засорять канбан. */
export function isFutureRecurringTask(task: Pick<Task, 'recurrence_id' | 'occurrence_date'>, today: string): boolean {
  return !!task.recurrence_id && !!task.occurrence_date && task.occurrence_date > today
}
