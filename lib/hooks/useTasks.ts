'use client'

import { useCallback } from 'react'
import { useTable } from './useTable'
import type { Assignee, InviteResponse, RecurrenceInput, Task, Status } from '@/lib/types'

type NewTask = Omit<Task, 'id' | 'created_at' | 'updated_at' | 'completed_at'>

export function useTasks() {
  const { items, loading, fetchAll, insert, update, remove, supabase, setItems } =
    useTable<Task>('tasks', { orderBy: { column: 'created_at', ascending: false } })

  const createTask = useCallback(async (task: NewTask) => {
    const now = new Date().toISOString()
    const optimistic: Task = {
      ...task,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
      // DB-триггер выставит completed_at при создании со статусом 'done';
      // оптимистично угадываем, иначе null.
      completed_at: task.status === 'done' ? now : null,
    }
    return insert(task as unknown as Record<string, unknown>, optimistic)
  }, [insert])

  const updateTask = useCallback(async (id: string, updates: Partial<Task>) => {
    return update(id, { ...updates, updated_at: new Date().toISOString() })
  }, [update])

  const deleteTask = useCallback((id: string) => remove(id), [remove])
  const moveTask = useCallback((id: string, status: Status) => updateTask(id, { status }), [updateTask])

  const respondToInvite = useCallback(async (
    taskId: string,
    response: InviteResponse,
    actor: Assignee,
  ): Promise<{ data: Task | null; error: unknown }> => {
    const { data, error } = await supabase.rpc('respond_to_invite_rpc', {
      p_task_id: taskId,
      p_response: response,
      p_actor: actor,
    })

    if (error) {
      await fetchAll()
      return { data: null, error }
    }

    const result = data as { ok?: boolean; error?: string; task?: Task } | null
    if (!result?.ok || !result.task) {
      await fetchAll()
      return { data: null, error: new Error(result?.error ?? 'Не удалось сохранить ответ') }
    }

    setItems(prev => prev.map(task => task.id === taskId ? result.task! : task))
    return { data: result.task, error: null }
  }, [supabase, fetchAll, setItems])

  const createRecurringTask = useCallback(async (
    task: NewTask,
    recurrence: RecurrenceInput,
    assignee: Assignee,
  ): Promise<{ error: unknown }> => {
    const { error } = await supabase.rpc('create_task_recurrence', {
      p_title: task.title,
      p_description: task.description,
      p_priority: task.priority,
      p_project_id: task.project_id,
      p_assignee: assignee,
      p_tags: task.tags,
      p_schedule_type: recurrence.schedule_type,
      p_weekdays: recurrence.weekdays,
      p_monthdays: recurrence.monthdays,
      p_starts_on: recurrence.starts_on,
      p_ends_on: recurrence.ends_on,
    })
    if (!error) await fetchAll()
    return { error }
  }, [supabase, fetchAll])

  const stopRecurringTask = useCallback(async (recurrenceId: string): Promise<{ error: unknown }> => {
    const { error } = await supabase.rpc('stop_task_recurrence', {
      p_recurrence_id: recurrenceId,
    })
    if (!error) await fetchAll()
    return { error }
  }, [supabase, fetchAll])

  const makeTaskRecurring = useCallback(async (
    taskId: string,
    recurrence: RecurrenceInput,
  ): Promise<{ error: unknown }> => {
    const { error } = await supabase.rpc('make_task_recurring', {
      p_task_id: taskId,
      p_schedule_type: recurrence.schedule_type,
      p_weekdays: recurrence.weekdays,
      p_monthdays: recurrence.monthdays,
    })
    if (!error) await fetchAll()
    return { error }
  }, [supabase, fetchAll])

  return {
    tasks: items, loading, fetchAll, createTask, createRecurringTask, stopRecurringTask, makeTaskRecurring,
    updateTask, deleteTask, moveTask, respondToInvite,
  }
}
