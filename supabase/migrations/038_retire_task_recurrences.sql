-- м.038 — регулярные задачи убраны из продукта.
--
-- Историю не удаляем: выполненные, сегодняшние и просроченные экземпляры
-- остаются обычными задачами. Только ещё не наступившие активные экземпляры
-- переводим в cancelled, чтобы они исчезли из рабочих представлений.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'task_recurrence_horizon') then
    perform cron.unschedule('task_recurrence_horizon');
  end if;
end $$;

update task_recurrences
set active = false,
    updated_at = now()
where active;

update tasks
set status = 'cancelled',
    updated_at = now()
where recurrence_id is not null
  and occurrence_date > current_date
  and status in ('todo', 'in_progress', 'paused');

-- Закрываем как RPC, так и прямую запись в таблицу. SELECT оставляем для
-- совместимости с историческими данными и возможного последующего аудита.
revoke insert, update, delete on table task_recurrences from anon, authenticated;

drop function if exists make_task_recurring(uuid, text, int[], int[]);
drop function if exists create_task_recurrence(text, text, text, uuid, text, text[], text, int[], int[], date, date);
drop function if exists stop_task_recurrence(uuid);
drop function if exists generate_all_task_recurrences(int);
drop function if exists generate_task_recurrence(uuid, date);
