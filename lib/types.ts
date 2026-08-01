export type Status = 'todo' | 'in_progress' | 'done' | 'paused' | 'cancelled'
export type Priority = 'high' | 'medium' | 'low'
export type Category = 'personal' | 'family' | 'work'
export type TagScope = 'general' | 'work'
export type Assignee = 'nick' | 'galya'
export type InviteResponse = 'accept' | 'tentative' | 'decline' | 'withdraw'
export type RecurrenceScheduleType = 'daily' | 'weekdays' | 'monthdays'

export interface RecurrenceInput {
  schedule_type: RecurrenceScheduleType
  weekdays: number[]
  monthdays: number[]
  starts_on: string
  ends_on: string | null
}

export interface Task {
  id: string
  title: string
  description: string | null
  status: Status
  priority: Priority
  category: Category
  project_id: string | null
  /** Список ответственных. Пустой массив = ничей (loose). м.008 */
  assignees: Assignee[]
  due_date: string | null
  start_date: string | null
  tags: string[]
  /** Кто предложил задачу (для семейных с двумя участниками). м.009 */
  invited_by: Assignee | null
  /** Статус ответа на предложение. м.009 */
  invite_status: 'none' | 'pending' | 'accepted' | 'tentative' | 'declined'
  /** Серия и исходная дата регулярного занятия. м.033 */
  recurrence_id?: string | null
  occurrence_date?: string | null
  /** Когда задача была первый раз закрыта (status='done'). Выставляется
   *  DB-триггером, не перезаписывается при повторных переходах. м.026 */
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface Project {
  id: string
  title: string
  description: string | null
  status: Status
  category: Category
  /** Список ответственных. Пустой массив = ничей. м.008 */
  assignees: Assignee[]
  start_date: string | null
  due_date: string | null
  created_at: string
  updated_at: string
}

export interface Comment {
  id: string
  task_id: string
  author: Assignee
  text: string
  kind: 'user' | 'audit'
  created_at: string
}

export const STATUSES: Record<Status, { label: string; color: string }> = {
  todo:        { label: 'Беклог',      color: 'gray'   },
  in_progress: { label: 'В процессе',  color: 'yellow' },
  done:        { label: 'Готово',      color: 'green'  },
  paused:      { label: 'Остановлено', color: 'orange' },
  cancelled:   { label: 'Отменено',    color: 'slate'  },
}

export const PRIORITIES: Record<Priority, { label: string; color: string }> = {
  high:   { label: 'Высокий', color: 'red'    },
  medium: { label: 'Средний', color: 'yellow' },
  low:    { label: 'Низкий',  color: 'green'  },
}

export const CATEGORIES: Record<Category, { label: string; icon: string }> = {
  personal: { label: 'Личное',   icon: '👤' },
  family:   { label: 'Семейное', icon: '👫' },
  work:     { label: 'Рабочее',  icon: '💼' },
}

export const ASSIGNEES: Record<Assignee, { label: string }> = {
  nick:  { label: 'Никита'  },
  galya: { label: 'Галочка' },
}

export interface Tag {
  id: string
  name: string
  color: string
  scope: TagScope
  created_at: string
}

/**
 * Фиксированный словарь тегов. Задачи хранят имена тегов, поэтому
 * сохраняем точные названия из текущего продукта.
 */
export const FIXED_TAGS: Tag[] = [
  { id: 'travel',  name: '✈️ Путешествия', color: 'blue',   scope: 'general', created_at: '' },
  { id: 'home',    name: '🏠 Дом',          color: 'orange', scope: 'general', created_at: '' },
  { id: 'charlie', name: '🐶 Чарли',       color: 'green',  scope: 'general', created_at: '' },
  { id: 'beauty',  name: '💅 Бьюти',        color: 'purple', scope: 'general', created_at: '' },
  { id: 'health',  name: '💊 Здоровье',     color: 'red',    scope: 'general', created_at: '' },
  { id: 'finance', name: '💰 Финансы',      color: 'orange', scope: 'general', created_at: '' },
  { id: 'weekend', name: '😎 Выходные',     color: 'yellow', scope: 'general', created_at: '' },
  { id: 'shopping',name: '🛍️ Шоппинг',     color: 'purple', scope: 'general', created_at: '' },
  { id: 'work',    name: '💼 Работа',       color: 'gray',   scope: 'work',    created_at: '' },
]

// Тип расписания привычки.
// - daily      — каждый день; weekdays/monthdays игнорируются
// - weekdays   — по конкретным дням недели (ISO 1=Пн … 7=Вс)
// - monthdays  — по конкретным дням месяца (1..31)
export type HabitScheduleType = RecurrenceScheduleType

// Регулярные задачи / привычки.
export interface Habit {
  id: string
  title: string
  description: string | null
  icon: string | null  // эмодзи (зарезервировано; пикер в UI убран — рисуем цветную точку)
  category: Exclude<Category, 'work'> // всегда 'personal' — привычки индивидуальны, в UI не задаётся
  assignee: Assignee | null  // = тот, кто создал привычку
  schedule_type: HabitScheduleType
  weekdays: number[]   // используется только для type='weekdays'
  monthdays: number[]  // используется только для type='monthdays'
  color: string        // палитра TAG_COLORS
  archived: boolean
  created_at: string
  updated_at: string
}

// Наличие лога = привычка выполнена в этот день.
export interface HabitLog {
  id: string
  habit_id: string
  date: string         // yyyy-MM-dd
  created_at: string
}

export const WEEKDAYS: { value: number; short: string; label: string }[] = [
  { value: 1, short: 'Пн', label: 'Понедельник' },
  { value: 2, short: 'Вт', label: 'Вторник'     },
  { value: 3, short: 'Ср', label: 'Среда'       },
  { value: 4, short: 'Чт', label: 'Четверг'     },
  { value: 5, short: 'Пт', label: 'Пятница'     },
  { value: 6, short: 'Сб', label: 'Суббота'     },
  { value: 7, short: 'Вс', label: 'Воскресенье' },
]

/** Запланирована ли привычка на эту дату по её расписанию. */
export function isHabitScheduledOn(habit: Habit, date: Date): boolean {
  if (habit.schedule_type === 'daily') return true
  if (habit.schedule_type === 'monthdays') return habit.monthdays.includes(date.getDate())
  // weekdays — дефолт и backwards-compat для существующих записей
  return habit.weekdays.includes(isoWeekday(date))
}

/** JS Date → ISO weekday (1=Пн … 7=Вс) */
export const isoWeekday = (d: Date): number => ((d.getDay() + 6) % 7) + 1

export const TAG_COLORS: Record<string, { label: string; bg: string; text: string }> = {
  gray:   { label: 'Серый',     bg: 'bg-gray-100   dark:bg-gray-700',    text: 'text-gray-700   dark:text-gray-100'   },
  red:    { label: 'Красный',   bg: 'bg-red-100    dark:bg-red-900/70',  text: 'text-red-700    dark:text-red-200'    },
  orange: { label: 'Оранжевый', bg: 'bg-orange-100 dark:bg-orange-900/70', text: 'text-orange-700 dark:text-orange-200' },
  yellow: { label: 'Жёлтый',    bg: 'bg-yellow-100 dark:bg-yellow-900/70', text: 'text-yellow-700 dark:text-yellow-100' },
  green:  { label: 'Зелёный',   bg: 'bg-green-100  dark:bg-green-900/70', text: 'text-green-700  dark:text-green-200'  },
  blue:   { label: 'Синий',     bg: 'bg-blue-100   dark:bg-blue-900/70', text: 'text-blue-700   dark:text-blue-200'   },
  purple: { label: 'Фиолет.',   bg: 'bg-purple-100 dark:bg-purple-900/70', text: 'text-purple-700 dark:text-purple-200' },
  pink:   { label: 'Розовый',   bg: 'bg-pink-100   dark:bg-pink-900/70', text: 'text-pink-700   dark:text-pink-200'   },
}

/**
 * Все статусы в каноническом порядке — используется там, где cancelled
 * тоже надо показывать (StatusMenu, селект в форме задачи/проекта, ListView).
 */
export const STATUS_ORDER: Status[] = ['todo', 'in_progress', 'done', 'paused', 'cancelled']

/**
 * Статусы, у которых есть колонка в Канбане. `cancelled` сюда НЕ входит:
 * отменённые задачи не отображаются в канбане, доступ только через
 * StatusMenu / форму / тоггл «Отменённые» в Списке.
 *
 * `as const` нужен, чтобы `(typeof KANBAN_STATUSES)[number]` сужался до
 * литеральных значений (а не до Status), и Record<KanbanStatus, ...> в
 * KanbanBoard.tsx не требовал ключ 'cancelled'.
 */
export const KANBAN_STATUSES = ['todo', 'in_progress', 'done', 'paused'] as const satisfies readonly Status[]
export type KanbanStatus = (typeof KANBAN_STATUSES)[number]

/**
 * Статусы, у которых задача считается «активной» (требует внимания, может
 * быть просроченной). `done`, `paused`, `cancelled` — НЕ активные:
 * done сделан, paused «вернёмся, не торопит», cancelled решён как «нет».
 * Используется в lib/dueStatus и в SQL-дайджестах (см. м.029).
 */
export const ACTIVE_STATUSES: Status[] = ['todo', 'in_progress']
