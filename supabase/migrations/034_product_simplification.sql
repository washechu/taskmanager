-- м.034 — упрощение основного сценария: рабочий контекст, scoped-теги,
-- повторение после создания и actionable-дайджесты без приоритетов.

alter table tasks drop constraint if exists tasks_category_check;
alter table tasks add constraint tasks_category_check
  check (category in ('personal', 'family', 'work'));

alter table projects drop constraint if exists projects_category_check;
alter table projects add constraint projects_category_check
  check (category in ('personal', 'family', 'work'));

alter table tags add column if not exists scope text not null default 'general';
alter table tags drop constraint if exists tags_scope_check;
alter table tags add constraint tags_scope_check check (scope in ('general', 'work'));

alter table task_recurrences add column if not exists category text not null default 'personal';
alter table task_recurrences drop constraint if exists task_recurrences_category_check;
alter table task_recurrences add constraint task_recurrences_category_check
  check (category in ('personal', 'work'));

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
      series.title, series.description, 'todo', 'medium', series.category,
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

-- Превращает уже созданную личную/рабочую задачу в первую задачу серии.
create or replace function make_task_recurring(
  p_task_id uuid,
  p_schedule_type text,
  p_weekdays int[],
  p_monthdays int[]
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  source tasks%rowtype;
  new_id uuid;
  first_date date;
  owner text;
begin
  if auth.role() <> 'authenticated' then raise exception 'authentication required'; end if;

  select * into source from tasks where id = p_task_id for update;
  if source.id is null then raise exception 'task not found'; end if;
  if source.recurrence_id is not null then raise exception 'task is already recurring'; end if;
  if source.category = 'family' then raise exception 'family recurrence is not supported'; end if;
  if p_schedule_type not in ('daily', 'weekdays', 'monthdays') then raise exception 'invalid schedule'; end if;
  if p_schedule_type = 'weekdays' and cardinality(coalesce(p_weekdays, '{}')) = 0 then raise exception 'weekdays required'; end if;
  if p_schedule_type = 'monthdays' and cardinality(coalesce(p_monthdays, '{}')) = 0 then raise exception 'monthdays required'; end if;

  owner := source.assignees[1];
  if owner is null or owner not in ('nick', 'galya') then raise exception 'task owner required'; end if;
  first_date := greatest(coalesce(source.due_date, current_date), current_date);
  while not (
    p_schedule_type = 'daily'
    or (p_schedule_type = 'weekdays' and extract(isodow from first_date)::int = any(p_weekdays))
    or (p_schedule_type = 'monthdays' and extract(day from first_date)::int = any(p_monthdays))
  ) loop
    first_date := first_date + 1;
  end loop;

  insert into task_recurrences(
    title, description, priority, category, project_id, assignee, tags,
    schedule_type, weekdays, monthdays, starts_on, ends_on
  ) values (
    source.title, source.description, 'medium', source.category, source.project_id, owner, source.tags,
    p_schedule_type, coalesce(p_weekdays, '{}'), coalesce(p_monthdays, '{}'), first_date, null
  ) returning id into new_id;

  update tasks
  set recurrence_id = new_id,
      occurrence_date = first_date,
      due_date = first_date,
      status = 'todo',
      priority = 'medium',
      updated_at = now()
  where id = source.id;

  perform generate_task_recurrence(new_id, current_date + 55);
  return new_id;
end;
$$;

revoke all on function make_task_recurring(uuid, text, int[], int[]) from public;
grant execute on function make_task_recurring(uuid, text, int[], int[]) to authenticated;

-- Audit продолжает работать при смене контекста, но больше не
-- создаёт технические записи о скрытом приоритете.
create or replace function _audit_task_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  actor text;
  out_text text[] := array[]::text[];
  added_a text[];
  removed_a text[];
  added_t text[];
  removed_t text[];
  old_proj text;
  new_proj text;
begin
  actor := _actor();
  if actor is null then return NEW; end if;

  if NEW.title is distinct from OLD.title then
    out_text := out_text || format('Название: «%s» → «%s»', OLD.title, NEW.title);
  end if;

  if NEW.status is distinct from OLD.status then
    out_text := out_text || format('Статус: %s → %s',
      case OLD.status when 'todo' then 'Беклог' when 'in_progress' then 'В процессе'
                      when 'done' then 'Готово' when 'paused' then 'Остановлено' else 'Отменено' end,
      case NEW.status when 'todo' then 'Беклог' when 'in_progress' then 'В процессе'
                      when 'done' then 'Готово' when 'paused' then 'Остановлено' else 'Отменено' end
    );
  end if;

  if NEW.category is distinct from OLD.category then
    out_text := out_text || format('Контекст: %s → %s',
      case OLD.category when 'personal' then 'Личное' when 'family' then 'Семейное' else 'Рабочее' end,
      case NEW.category when 'personal' then 'Личное' when 'family' then 'Семейное' else 'Рабочее' end
    );
  end if;

  if NEW.assignees is distinct from OLD.assignees then
    added_a := array(select unnest(NEW.assignees) except select unnest(OLD.assignees));
    removed_a := array(select unnest(OLD.assignees) except select unnest(NEW.assignees));
    if cardinality(added_a) > 0 then
      out_text := out_text || ('Добавлен участник: ' || (
        select string_agg(case x when 'nick' then 'Никита' when 'galya' then 'Галочка' else x end, ', ')
        from unnest(added_a) x
      ));
    end if;
    if cardinality(removed_a) > 0 then
      out_text := out_text || ('Убран участник: ' || (
        select string_agg(case x when 'nick' then 'Никита' when 'galya' then 'Галочка' else x end, ', ')
        from unnest(removed_a) x
      ));
    end if;
  end if;

  if NEW.project_id is distinct from OLD.project_id then
    select title into old_proj from projects where id = OLD.project_id;
    select title into new_proj from projects where id = NEW.project_id;
    out_text := out_text || format('Проект: %s → %s', coalesce(old_proj, '—'), coalesce(new_proj, '—'));
  end if;

  if NEW.due_date is distinct from OLD.due_date then
    out_text := out_text || format('Дедлайн: %s → %s',
      coalesce(OLD.due_date::text, '—'), coalesce(NEW.due_date::text, '—'));
  end if;

  if coalesce(NEW.description, '') <> coalesce(OLD.description, '') then
    out_text := out_text || 'Описание обновлено';
  end if;

  if NEW.tags is distinct from OLD.tags then
    added_t := array(select unnest(NEW.tags) except select unnest(OLD.tags));
    removed_t := array(select unnest(OLD.tags) except select unnest(NEW.tags));
    if cardinality(added_t) > 0 then
      out_text := out_text || ('Добавлен тег: ' || (
        select string_agg(format('«%s»', x), ', ') from unnest(added_t) x
      ));
    end if;
    if cardinality(removed_t) > 0 then
      out_text := out_text || ('Удалён тег: ' || (
        select string_agg(format('«%s»', x), ', ') from unnest(removed_t) x
      ));
    end if;
  end if;

  if NEW.invite_status is distinct from OLD.invite_status then
    if OLD.invite_status = 'pending' then
      if NEW.invite_status = 'accepted' then
        out_text := out_text || 'Принял предложение';
      elsif NEW.invite_status = 'tentative' then
        out_text := out_text || 'Сказал: думаю';
      elsif NEW.invite_status in ('declined', 'none') then
        if actor = OLD.invited_by then
          out_text := out_text || 'Отозвал предложение';
        else
          out_text := out_text || 'Отклонил предложение';
        end if;
      end if;
    elsif OLD.invite_status = 'accepted' and NEW.invite_status = 'tentative' then
      out_text := out_text || 'Изменил ответ: думаю';
    elsif OLD.invite_status = 'tentative' and NEW.invite_status = 'accepted' then
      out_text := out_text || 'Изменил ответ: принял';
    end if;
  end if;

  if cardinality(out_text) > 0 then
    insert into comments(task_id, kind, author, text)
    values (NEW.id, 'audit', actor, array_to_string(out_text, '; '));
  end if;
  return NEW;
end;
$$;

create or replace function _today_web_app_markup()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  app_url text;
begin
  select value into app_url from app_settings where key = 'app_url';
  if app_url is null or app_url !~ '^https://' then return null; end if;
  return jsonb_build_object(
    'inline_keyboard', jsonb_build_array(jsonb_build_array(
      jsonb_build_object(
        'text', '☀️ Открыть Сегодня',
        'web_app', jsonb_build_object('url', rtrim(app_url, '/') || '/today')
      )
    ))
  );
end;
$$;

create or replace function send_morning_digest()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  link record;
  today date := current_date;
  overdue_count int;
  overdue_text text;
  today_tasks_text text;
  habits_text text;
  body text;
  display_name text;
begin
  for link in select assignee, chat_id from telegram_links loop
    display_name := case link.assignee when 'nick' then 'Никита' else 'Галочка' end;

    select count(*) into overdue_count
    from tasks
    where status not in ('done', 'paused', 'cancelled')
      and due_date is not null and due_date < today
      and (link.assignee = any(assignees) or (assignees = '{}' and category in ('personal', 'work')));

    select string_agg('   • ' || _html_escape(title) || ' <i>(' || due_date || ')</i>', E'\n' order by due_date, title)
    into overdue_text
    from (
      select title, due_date from tasks
      where status not in ('done', 'paused', 'cancelled')
        and due_date is not null and due_date < today
        and (link.assignee = any(assignees) or (assignees = '{}' and category in ('personal', 'work')))
      order by due_date, title limit 5
    ) t;

    select string_agg('   • ' || _html_escape(title), E'\n' order by title)
    into today_tasks_text
    from (
      select title from tasks
      where status not in ('done', 'paused', 'cancelled') and due_date = today
        and (link.assignee = any(assignees) or (assignees = '{}' and category in ('personal', 'work')))
      order by title limit 10
    ) t;

    select string_agg('   • ' || _html_escape(title), E'\n' order by title) into habits_text
    from habits h
    where h.assignee = link.assignee and h.archived = false
      and (
        h.schedule_type = 'daily'
        or (h.schedule_type = 'weekdays' and extract(isodow from today)::int = any(h.weekdays))
        or (h.schedule_type = 'monthdays' and extract(day from today)::int = any(h.monthdays))
      )
      and not exists (select 1 from habit_logs l where l.habit_id = h.id and l.date = today);

    if overdue_count = 0 and today_tasks_text is null and habits_text is null then continue; end if;

    body := '🌅 Доброе утро, ' || display_name || '!';
    if overdue_count > 0 then
      body := body || E'\n\n🔥 Просрочено (' || overdue_count || E'):\n' || overdue_text;
      if overdue_count > 5 then body := body || E'\n   <i>…и ещё ' || (overdue_count - 5) || '</i>'; end if;
    end if;
    if today_tasks_text is not null then body := body || E'\n\nНа сегодня:\n' || today_tasks_text; end if;
    if habits_text is not null then body := body || E'\n\n🔁 Привычки:\n' || habits_text; end if;

    perform _send_telegram(link.chat_id, body, link.assignee, 'morning', _today_web_app_markup());
  end loop;
end;
$$;

-- Вечером не повторяем старые просрочки: напоминаем только о том,
-- что пользователь действительно планировал на сегодняшний день.
create or replace function send_evening_digest()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  link record;
  today date := current_date;
  today_tasks_text text;
  habits_text text;
  body text;
  display_name text;
begin
  for link in select assignee, chat_id from telegram_links loop
    display_name := case link.assignee when 'nick' then 'Никита' else 'Галочка' end;

    select string_agg('   • ' || _html_escape(title), E'\n' order by title)
    into today_tasks_text
    from (
      select title from tasks
      where status not in ('done', 'paused', 'cancelled') and due_date = today
        and (link.assignee = any(assignees) or (assignees = '{}' and category in ('personal', 'work')))
      order by title limit 10
    ) t;

    select string_agg('   • ' || _html_escape(title), E'\n' order by title) into habits_text
    from habits h
    where h.assignee = link.assignee and h.archived = false
      and (
        h.schedule_type = 'daily'
        or (h.schedule_type = 'weekdays' and extract(isodow from today)::int = any(h.weekdays))
        or (h.schedule_type = 'monthdays' and extract(day from today)::int = any(h.monthdays))
      )
      and not exists (select 1 from habit_logs l where l.habit_id = h.id and l.date = today);

    if today_tasks_text is null and habits_text is null then continue; end if;

    body := '🌙 ' || display_name || ', на сегодня осталось:';
    if today_tasks_text is not null then body := body || E'\n\nЗадачи:\n' || today_tasks_text; end if;
    if habits_text is not null then body := body || E'\n\n🔁 Привычки:\n' || habits_text; end if;

    perform _send_telegram(link.chat_id, body, link.assignee, 'evening', _today_web_app_markup());
  end loop;
end;
$$;
