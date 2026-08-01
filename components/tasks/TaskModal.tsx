'use client'

import { useState } from 'react'
import { TaskForm } from './TaskForm'
import { RecurrenceSetup } from './RecurrenceSetup'
import { CommentSection } from './CommentSection'
import { ProjectPickerSheet } from './ProjectPickerSheet'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { IconButton } from '@/components/ui/IconButton'
import { TagChip } from '@/components/ui/TagChip'
import { StatusMenu } from '@/components/ui/StatusMenu'
import { CATEGORIES, ASSIGNEES } from '@/lib/types'
import { useTags } from '@/lib/hooks/useTags'
import { computeTaskStats, formatDays } from '@/lib/taskStats'
import { formatShortDate } from '@/lib/dates'
import type { Task, Project, Assignee, InviteResponse, RecurrenceInput } from '@/lib/types'

interface TaskModalProps {
  task: Task
  projects: Project[]
  currentUser: Assignee
  onUpdate: (id: string, updates: Partial<Task>) => Promise<{ error: unknown }>
  onRespondToInvite: (id: string, response: InviteResponse, actor: Assignee) => Promise<{ data: Task | null; error: unknown }>
  onDelete: (id: string) => Promise<{ error: unknown }>
  onStopRecurrence?: (recurrenceId: string) => Promise<{ error: unknown }>
  onMakeRecurring?: (taskId: string, recurrence: RecurrenceInput) => Promise<{ error: unknown }>
  onClose: () => void
}

export function TaskModal({
  task, projects, currentUser, onUpdate, onRespondToInvite, onDelete, onStopRecurrence, onMakeRecurring, onClose,
}: TaskModalProps) {
  const [editing, setEditing] = useState(false)
  const [settingRecurrence, setSettingRecurrence] = useState(false)
  const [projectPickerOpen, setProjectPickerOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const { tags: allTags } = useTags()

  const handleUpdate = async (data: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>) => {
    await onUpdate(task.id, data)
    setEditing(false)
  }

  const handleDelete = async () => {
    await onDelete(task.id)
    onClose()
  }

  const handleStopRecurrence = async () => {
    if (!task.recurrence_id || !onStopRecurrence) return
    await onStopRecurrence(task.recurrence_id)
    onClose()
  }

  const handleMakeRecurring = async (recurrence: RecurrenceInput) => {
    if (!onMakeRecurring) return
    const result = await onMakeRecurring(task.id, recurrence)
    if (result.error) throw result.error
    onClose()
  }

  return (
    <Modal
      onClose={onClose}
      title={editing ? 'Редактировать задачу' : task.title}
      headerActions={!editing && (
        <>
          <IconButton size="sm" onClick={() => setEditing(true)} title="Редактировать" aria-label="Редактировать">✏️</IconButton>
          {!task.recurrence_id && (
            <IconButton size="sm" tone="danger" onClick={() => setConfirmDelete(true)} title="Удалить" aria-label="Удалить">🗑️</IconButton>
          )}
        </>
      )}
    >
      {editing ? (
        <TaskForm
          initial={task}
          defaultAssignee={currentUser}
          onSubmit={handleUpdate}
          onCancel={() => setEditing(false)}
          submitLabel="Сохранить"
        />
      ) : (
            <div className="min-w-0 space-y-4 overflow-x-hidden">
              <InviteBlock task={task} currentUser={currentUser} onRespond={onRespondToInvite} />

              {/* Status (clickable, в 1 тап меняется) + context */}
              <div className="flex flex-wrap items-center gap-2">
                <StatusMenu
                  value={task.status}
                  onChange={s => onUpdate(task.id, { status: s })}
                />
                <span className="inline-flex h-10 items-center rounded-full bg-gray-100 px-3.5 text-sm font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                  {CATEGORIES[task.category].label}
                </span>
                {!task.recurrence_id && task.category !== 'family' && onMakeRecurring && (
                  <button
                    type="button"
                    onClick={() => setSettingRecurrence(true)}
                    className="inline-flex h-10 items-center rounded-full bg-gray-100 px-3.5 text-sm font-medium text-gray-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-gray-800 dark:text-gray-200"
                  >
                    Повторение
                  </button>
                )}
                {task.recurrence_id && (
                  <span className="inline-flex h-10 items-center rounded-full bg-blue-100 px-3.5 text-sm font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    Повторение
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setProjectPickerOpen(true)}
                  className={`inline-flex h-10 max-w-full items-center rounded-full px-3.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    task.project_id
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200'
                  }`}
                >
                  <span className="truncate">
                    {task.project_id
                      ? `Проект · ${projects.find(project => project.id === task.project_id)?.title ?? '—'}`
                      : 'Проект'}
                  </span>
                </button>
              </div>

              {task.recurrence_id && task.status !== 'done' && task.status !== 'cancelled' && (
                <div className="flex flex-wrap gap-4">
                  <button
                    type="button"
                    onClick={() => onUpdate(task.id, { status: 'cancelled' })}
                    className="text-sm text-gray-500 underline decoration-dotted underline-offset-4 hover:text-gray-900 dark:hover:text-gray-100"
                  >
                    Пропустить это занятие
                  </button>
                  {onStopRecurrence && (
                    <button
                      type="button"
                      onClick={() => setConfirmStop(true)}
                      className="text-sm text-red-500 underline decoration-dotted underline-offset-4 hover:text-red-700"
                    >
                      Остановить серию
                    </button>
                  )}
                </div>
              )}

              {task.description && (
                <p className="max-w-full whitespace-pre-wrap break-words text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">{task.description}</p>
              )}

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {task.start_date && (
                  <div className="min-w-0">
                    <span className="text-xs text-gray-400">Начало</span>
                    <p className="font-medium text-gray-600 dark:text-gray-100">{formatShortDate(task.start_date)}</p>
                  </div>
                )}
                {task.due_date && (
                  <div className="min-w-0">
                    <span className="text-xs text-gray-400">Дедлайн</span>
                    <p className="font-medium text-gray-600 dark:text-gray-100">{formatShortDate(task.due_date)}</p>
                  </div>
                )}
                {task.completed_at && (
                  <div className="min-w-0">
                    <span className="text-xs text-gray-400">Закрыто</span>
                    <p className="font-medium text-gray-600 dark:text-gray-100">{formatShortDate(task.completed_at)}</p>
                  </div>
                )}
                {task.assignees.length > 0 && (
                  <div className="min-w-0">
                    <span className="text-xs text-gray-400">
                      {task.assignees.length > 1 ? 'Участники' : 'Участник'}
                    </span>
                    <p className="break-words font-medium text-gray-600 [overflow-wrap:anywhere] dark:text-gray-100">
                      {task.assignees.map(a => a === 'nick' ? 'Никита' : 'Галочка').join(' + ')}
                    </p>
                  </div>
                )}
              </div>

              {task.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {task.tags.map(tag => (
                    <TagChip key={tag} name={tag} tags={allTags} size="md" />
                  ))}
                </div>
              )}

              <TaskTtmBlock task={task} />

          <CommentSection taskId={task.id} currentUser={currentUser} />
        </div>
      )}

      {settingRecurrence && (
        <Modal onClose={() => setSettingRecurrence(false)} title="Повторение" size="md" layer="confirm">
          <RecurrenceSetup
            initialDueDate={task.due_date}
            onSubmit={handleMakeRecurring}
            onCancel={() => setSettingRecurrence(false)}
          />
        </Modal>
      )}

      <ProjectPickerSheet
        open={projectPickerOpen}
        projects={projects}
        value={task.project_id}
        category={task.category}
        currentUser={currentUser}
        onChange={projectId => onUpdate(task.id, { project_id: projectId })}
        onClose={() => setProjectPickerOpen(false)}
      />

      <ConfirmModal
        open={confirmDelete}
        title="Удалить задачу?"
        message="Задача будет удалена безвозвратно вместе со всеми комментариями."
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      <ConfirmModal
        open={confirmStop}
        title="Остановить серию?"
        message="Сегодняшнее и прошлые занятия останутся. Будущие будут отменены."
        confirmLabel="Остановить"
        onConfirm={handleStopRecurrence}
        onCancel={() => setConfirmStop(false)}
      />
    </Modal>
  )
}

/**
 * Блок ответа на семейное предложение. Логика:
 *   • invite_status='pending' и я НЕ инициатор → 3 кнопки (Принять / Думаю / Отклонить)
 *   • invite_status='pending' и я инициатор → «Ждём ответа от …»
 *   • invite_status='accepted'/'tentative' → чип со статусом + (если я отвечавший)
 *     кнопка переключения между accepted ↔ tentative
 *   • Иначе не рендерим ничего
 */
function InviteBlock({
  task, currentUser, onRespond,
}: {
  task: Task
  currentUser: Assignee
  onRespond: (id: string, response: InviteResponse, actor: Assignee) => Promise<{ data: Task | null; error: unknown }>
}) {
  const [responding, setResponding] = useState<InviteResponse | null>(null)
  const [responseError, setResponseError] = useState<string | null>(null)
  const isInviter = task.invited_by === currentUser
  const isTaskActive = task.status === 'todo' || task.status === 'in_progress'
  const otherParticipant = task.assignees.find(a => a !== task.invited_by) ?? null

  const respond = async (response: InviteResponse) => {
    if (responding) return
    setResponding(response)
    setResponseError(null)
    const result = await onRespond(task.id, response, currentUser)
    if (result.error) {
      console.error('Invite response failed:', result.error)
      setResponseError(
        result.error instanceof Error && result.error.message === 'task is not active'
          ? 'Задача уже завершена или остановлена.'
          : 'Не удалось сохранить ответ. Попробуй ещё раз.',
      )
    }
    setResponding(null)
  }

  // Pending — поверх всего
  if (task.invite_status === 'pending') {
    if (!isTaskActive) {
      return (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800/40 dark:text-gray-300">
          Задача уже завершена или остановлена — ответ больше не требуется.
        </div>
      )
    }
    if (isInviter) {
      return (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
          <div className="flex items-center justify-between gap-3">
            <span>⏳ Ждём ответа от <b>{otherParticipant ? ASSIGNEES[otherParticipant].label : '…'}</b></span>
            <InviteAction onClick={() => void respond('withdraw')} title="Отозвать" tone="danger" compact disabled={!!responding}>↩️</InviteAction>
          </div>
          {responseError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{responseError}</p>}
        </div>
      )
    }
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/40">
        <p className="text-sm text-blue-900 dark:text-blue-100">
          👋 <b>{task.invited_by ? ASSIGNEES[task.invited_by].label : 'Партнёр'}</b> предложил тебе задачу. Что скажешь?
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <InviteAction onClick={() => void respond('accept')} title="Принять" disabled={!!responding}>✅</InviteAction>
          <InviteAction onClick={() => void respond('tentative')} title="Думаю" disabled={!!responding}>🤔</InviteAction>
          <InviteAction onClick={() => void respond('decline')} title="Отклонить" tone="danger" disabled={!!responding}>❌</InviteAction>
        </div>
        {responseError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{responseError}</p>}
      </div>
    )
  }

  // Финальный статус — accepted / tentative
  if (task.invite_status === 'accepted' || task.invite_status === 'tentative') {
    const canSwitch = !isInviter && isTaskActive
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-gray-800/40 md:flex md:items-center md:justify-between md:gap-3">
        <p className="text-gray-900 dark:text-gray-100">
          {task.invite_status === 'accepted'
            ? <>✅ <b>{otherParticipant ? ASSIGNEES[otherParticipant].label : '…'}</b> принял предложение</>
            : <>🤔 <b>{otherParticipant ? ASSIGNEES[otherParticipant].label : '…'}</b> думает</>}
        </p>
        {canSwitch && (
          <div className="mt-3 grid grid-cols-2 gap-2 md:mt-0 md:flex md:flex-shrink-0">
            {task.invite_status === 'tentative' && (
              <InviteAction onClick={() => void respond('accept')} title="Принять" compactOnDesktop disabled={!!responding}>✅</InviteAction>
            )}
            {task.invite_status === 'accepted' && (
              <InviteAction onClick={() => void respond('tentative')} title="Думаю" compactOnDesktop disabled={!!responding}>🤔</InviteAction>
            )}
            <InviteAction onClick={() => void respond('decline')} title="Отклонить" tone="danger" compactOnDesktop disabled={!!responding}>❌</InviteAction>
          </div>
        )}
        {responseError && <p className="mt-2 text-xs text-red-600 dark:text-red-400 md:basis-full">{responseError}</p>}
      </div>
    )
  }

  // 'none' / 'declined' / отсутствие приглашения — ничего не показываем.
  // История ответа всё равно видна в audit-комментариях ниже.
  return null
}

/**
 * Кнопка-эмодзи без подписи, занимает всю ширину ячейки grid'а.
 * Без подписи опираемся на цвет эмодзи; tone='danger' добавляет красную
 * подсветку на hover, чтобы «отклонить» отличалось от «принять/думаю».
 */
function InviteAction({
  children, onClick, title, tone = 'default', compactOnDesktop = false, compact = false, disabled = false,
}: {
  children: React.ReactNode
  onClick: () => void
  title: string
  tone?: 'default' | 'danger'
  /** Quadrate 40×40 на десктопе (для inline-режима accepted/tentative). */
  compactOnDesktop?: boolean
  /** Quadrate 40×40 на всех экранах, не растягивается (для одиночной кнопки в строке). */
  compact?: boolean
  disabled?: boolean
}) {
  const hover = tone === 'danger'
    ? 'hover:border-red-300 hover:bg-red-50 dark:hover:border-red-800 dark:hover:bg-red-950'
    : 'hover:border-gray-300 hover:bg-gray-50 dark:hover:border-gray-600 dark:hover:bg-gray-700'
  const width = compact ? 'w-10 flex-shrink-0' : compactOnDesktop ? 'md:w-10' : ''
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className={`flex h-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-lg transition-colors disabled:cursor-wait disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 ${width} ${hover}`}
    >
      {children}
    </button>
  )
}

/**
 * TTM-блок: 2-3 цветные карточки с метриками задачи. Состав адаптируется под
 * статус (см. computeTaskStats). Не рендерится, если нет ни одной цифры
 * (свежая задача без start_date и без due_date — totalDays будет, но
 * показывать одну единицу бессмысленно).
 */
function TaskTtmBlock({ task }: { task: Task }) {
  const stats = computeTaskStats(task)

  // Если совсем пусто — не показываем (теоретически невозможно: created_at есть всегда)
  if (stats.inProgressDays === null && stats.totalDays === null && stats.dueDelta === null) {
    return null
  }

  const isDone = task.status === 'done'
  const isInProgress = task.status === 'in_progress'

  // ── In_progress label/colour ──
  const inProgressLabel = isDone ? 'Делали' : 'В работе'
  const inProgressColor = isDone ? 'green' : 'orange'

  // ── due-delta: для done = опережение/опоздание, для остальных = до дедлайна / просрочка ──
  let dueLabel = ''
  let dueValue = ''
  let dueColor: keyof typeof TTM_COLOR = 'muted'
  if (stats.dueDelta !== null) {
    if (isDone) {
      if (stats.dueDelta >= 0) {
        dueLabel = 'Опередили на'
        dueValue = formatDays(stats.dueDelta)
        dueColor = 'green'
      } else {
        dueLabel = 'Опоздали на'
        dueValue = formatDays(-stats.dueDelta)
        dueColor = 'red'
      }
    } else if (stats.dueDelta >= 0) {
      dueLabel = 'До дедлайна'
      dueValue = formatDays(stats.dueDelta)
      dueColor = stats.dueDelta <= 1 ? 'red' : stats.dueDelta <= 3 ? 'yellow' : 'green'
    } else {
      dueLabel = 'Просрочено на'
      dueValue = formatDays(-stats.dueDelta)
      dueColor = 'red'
    }
  }

  return (
    <div className="pt-2">
      <h4 className="mb-3 border-b border-gray-100 pb-2 text-sm font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-100">
        Сроки (в днях)
      </h4>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {/* В работе / Делали — только если был старт работы */}
        {stats.inProgressDays !== null && (isDone || isInProgress) && (
          <TtmCard label={inProgressLabel} value={formatDays(stats.inProgressDays)} color={inProgressColor} />
        )}
        {/* От создания — всегда */}
        {stats.totalDays !== null && (
          <TtmCard label="От создания" value={formatDays(stats.totalDays)} color="blue" />
        )}
        {/* До дедлайна / опережение / опоздание */}
        {dueLabel && (
          <TtmCard label={dueLabel} value={dueValue} color={dueColor} />
        )}
      </div>
    </div>
  )
}

const TTM_COLOR = {
  orange: 'text-orange-600 dark:text-orange-400',
  green:  'text-green-600  dark:text-green-400',
  yellow: 'text-yellow-600 dark:text-yellow-400',
  red:    'text-red-600    dark:text-red-400',
  blue:   'text-blue-600   dark:text-blue-400',
  muted:  'text-gray-400',
} as const

function TtmCard({ label, value, color }: { label: string; value: string; color: keyof typeof TTM_COLOR }) {
  const isEmpty = value === '—' || value === '0'
  const valueCls = isEmpty ? TTM_COLOR.muted : TTM_COLOR[color]
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/40">
      <div className="text-[11px] uppercase tracking-wide text-gray-400">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${valueCls}`}>
        {value}
      </div>
    </div>
  )
}
