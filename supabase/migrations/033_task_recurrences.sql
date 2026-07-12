-- м.033 — личные регулярные задачи.
--
-- Серия хранит шаблон + расписание. Каждое занятие материализуется
-- как обычная tasks-row на 8 недель вперёд. Пропущенные занятия не меняют
-- статус автоматически и остаются просроченными.

create table task_recurrences (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  priority text not null default 'medium'
    check (priority in ('high', 'medium', 'low')),
  project_id uuid references projects(id) on delete set null,
  assignee text not null check (assignee in ('nick', 'galya')),
  tags text[] not null default '{}',
  schedule_type text not null
    check (schedule_type in ('daily', 'weekdays', 'monthdays')),
  weekdays int[] not null default '{}'
    check (weekdays <@ array[1,2,3,4,5,6,7]),
  monthdays int[] not null default '{}'
    check (monthdays <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31]),
  starts_on date not null,
  ends_on date,
  active boolean not null default true,
  generated_through date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check (schedule_type <> 'weekdays' or cardinality(weekdays) > 0),
  check (schedule_type <> 'monthdays' or cardinality(monthdays) > 0)
);

alter table tasks
  add column recurrence_id uuid references task_recurrences(id) on delete set null,
  add column occurrence_date date;

alter table tasks add constraint tasks_recurrence_occurrence_pair
  check (
    (recurrence_id is null and occurrence_date is null)
    or (recurrence_id is not null and occurrence_date is not null)
  );

create unique index tasks_recurrence_occurrence_unique
  on tasks(recurrence_id, occurrence_date)
  where recurrence_id is not null;
create index tasks_recurrence_id_idx on tasks(recurrence_id);

alter table task_recurrences enable row level security;
create policy "Authenticated read task recurrences" on task_recurrences
  for select using (auth.role() = 'authenticated');
create policy "Authenticated insert task recurrences" on task_recurrences
  for insert with check (auth.role() = 'authenticated');
create policy "Authenticated update task recurrences" on task_recurrences
  for update using (auth.role() = 'authenticated');

-- Дозаполняет одну серию до p_horizon. ON CONFLICT делает вызов идемпотентным.
create or replace function generate_task_recurrence(p_recurrence_id uuid, p_horizon date)
returns int
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  series task_recurrences%rowtype;
  occurrence date;
  range_end date;
  inserted_count int := 0;
begin
  select * into series from task_recurrences where id = p_recurrence_id;
  if series.id is null or not series.active then return 0; end if;

  range_end := least(p_horizon, coalesce(series.ends_on, p_horizon));
  if range_end < greatest(series.starts_on, current_date) then return 0; end if;

  for occurrence in
    select occurrence_ts::date
    from generate_series(
      greatest(series.starts_on, current_date)::timestamp,
      range_end::timestamp,
      interval '1 day'
    ) g(occurrence_ts)
    where
      series.schedule_type = 'daily'
      or (series.schedule_type = 'weekdays' and extract(isodow from occurrence_ts)::int = any(series.weekdays))
      or (series.schedule_type = 'monthdays' and extract(day from occurrence_ts)::int = any(series.monthdays))
  loop
    insert into tasks(
      title, description, status, priority, category, project_id, assignees,
      due_date, start_date, tags, invited_by, invite_status,
      recurrence_id, occurrence_date
    ) values (
      series.title, series.description, 'todo', series.priority, 'personal',
      series.project_id, array[series.assignee], occurrence, null, series.tags,
      null, 'none', series.id, occurrence
    )
    on conflict (recurrence_id, occurrence_date) where recurrence_id is not null do nothing;

    if found then inserted_count := inserted_count + 1; end if;
  end loop;

  update task_recurrences
  set generated_through = greatest(coalesce(generated_through, range_end), range_end),
      updated_at = now()
  where id = series.id;
  return inserted_count;
end;
$$;

-- Атомарно создаёт серию и первые 8 недель занятий.
create or replace function create_task_recurrence(
  p_title text,
  p_description text,
  p_priority text,
  p_project_id uuid,
  p_assignee text,
  p_tags text[],
  p_schedule_type text,
  p_weekdays int[],
  p_monthdays int[],
  p_starts_on date,
  p_ends_on date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  new_id uuid;
begin
  if auth.role() <> 'authenticated' then raise exception 'authentication required'; end if;
  if p_starts_on < current_date then raise exception 'starts_on cannot be in the past'; end if;

  insert into task_recurrences(
    title, description, priority, project_id, assignee, tags,
    schedule_type, weekdays, monthdays, starts_on, ends_on
  ) values (
    trim(p_title), p_description, p_priority, p_project_id, p_assignee, coalesce(p_tags, '{}'),
    p_schedule_type, coalesce(p_weekdays, '{}'), coalesce(p_monthdays, '{}'), p_starts_on, p_ends_on
  ) returning id into new_id;

  perform generate_task_recurrence(new_id, current_date + 55);
  return new_id;
end;
$$;

create or replace function generate_all_task_recurrences(p_days_ahead int default 55)
returns int
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  series_id uuid;
  total int := 0;
begin
  for series_id in select id from task_recurrences where active loop
    total := total + generate_task_recurrence(series_id, current_date + greatest(p_days_ahead, 1));
  end loop;
  return total;
end;
$$;

-- Останавливает серию: история и сегодняшнее занятие остаются,
-- будущие незавершённые экземпляры переводятся в cancelled.
create or replace function stop_task_recurrence(p_recurrence_id uuid)
returns int
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  affected int := 0;
begin
  if auth.role() <> 'authenticated' then raise exception 'authentication required'; end if;

  update task_recurrences
  set active = false, updated_at = now()
  where id = p_recurrence_id and active;

  update tasks
  set status = 'cancelled', updated_at = now()
  where recurrence_id = p_recurrence_id
    and occurrence_date > current_date
    and status in ('todo', 'in_progress', 'paused');
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- RPC-поверхность: прямой вызов доступен только авторизованным;
-- generate_all остаётся только для владельца/pg_cron.
revoke all on function generate_task_recurrence(uuid, date) from public;
revoke all on function create_task_recurrence(text, text, text, uuid, text, text[], text, int[], int[], date, date) from public;
revoke all on function generate_all_task_recurrences(int) from public;
revoke all on function stop_task_recurrence(uuid) from public;
grant execute on function generate_task_recurrence(uuid, date) to authenticated;
grant execute on function create_task_recurrence(text, text, text, uuid, text, text[], text, int[], int[], date, date) to authenticated;
grant execute on function stop_task_recurrence(uuid) to authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'task_recurrence_horizon') then
    perform cron.unschedule('task_recurrence_horizon');
  end if;
end $$;

-- 03:15 МСК. Каждый день добавляем край горизонта; дубли запрещены unique index.
select cron.schedule(
  'task_recurrence_horizon',
  '15 0 * * *',
  $$select public.generate_all_task_recurrences(55)$$
);
