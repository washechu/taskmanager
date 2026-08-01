-- м.036 — исправляет атомарность task audit и обновляет имя Telegram-бота.
--
-- В _audit_task_changes выражения вида `text[] || 'строка'` заставляли
-- PostgreSQL трактовать строковый литерал как text[]; ответы «Думаю»,
-- «Принять», «Отклонить» и отзыв падали с malformed array literal, а вместе
-- с audit-триггером откатывался и основной UPDATE задачи.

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
    out_text := array_append(out_text, format('Название: «%s» → «%s»', OLD.title, NEW.title));
  end if;

  if NEW.status is distinct from OLD.status then
    out_text := array_append(out_text, format('Статус: %s → %s',
      case OLD.status when 'todo' then 'Беклог' when 'in_progress' then 'В процессе'
                      when 'done' then 'Готово' when 'paused' then 'Остановлено' else 'Отменено' end,
      case NEW.status when 'todo' then 'Беклог' when 'in_progress' then 'В процессе'
                      when 'done' then 'Готово' when 'paused' then 'Остановлено' else 'Отменено' end
    ));
  end if;

  if NEW.category is distinct from OLD.category then
    out_text := array_append(out_text, format('Контекст: %s → %s',
      case OLD.category when 'personal' then 'Личное' when 'family' then 'Семейное' else 'Рабочее' end,
      case NEW.category when 'personal' then 'Личное' when 'family' then 'Семейное' else 'Рабочее' end
    ));
  end if;

  if NEW.assignees is distinct from OLD.assignees then
    added_a := array(select unnest(NEW.assignees) except select unnest(OLD.assignees));
    removed_a := array(select unnest(OLD.assignees) except select unnest(NEW.assignees));
    if cardinality(added_a) > 0 then
      out_text := array_append(out_text, 'Добавлен участник: ' || (
        select string_agg(case x when 'nick' then 'Никита' when 'galya' then 'Галочка' else x end, ', ')
        from unnest(added_a) x
      ));
    end if;
    if cardinality(removed_a) > 0 then
      out_text := array_append(out_text, 'Убран участник: ' || (
        select string_agg(case x when 'nick' then 'Никита' when 'galya' then 'Галочка' else x end, ', ')
        from unnest(removed_a) x
      ));
    end if;
  end if;

  if NEW.project_id is distinct from OLD.project_id then
    select title into old_proj from projects where id = OLD.project_id;
    select title into new_proj from projects where id = NEW.project_id;
    out_text := array_append(out_text,
      format('Проект: %s → %s', coalesce(old_proj, '—'), coalesce(new_proj, '—'))
    );
  end if;

  if NEW.due_date is distinct from OLD.due_date then
    out_text := array_append(out_text, format('Дедлайн: %s → %s',
      coalesce(OLD.due_date::text, '—'), coalesce(NEW.due_date::text, '—')
    ));
  end if;

  if coalesce(NEW.description, '') <> coalesce(OLD.description, '') then
    out_text := array_append(out_text, 'Описание обновлено');
  end if;

  if NEW.tags is distinct from OLD.tags then
    added_t := array(select unnest(NEW.tags) except select unnest(OLD.tags));
    removed_t := array(select unnest(OLD.tags) except select unnest(NEW.tags));
    if cardinality(added_t) > 0 then
      out_text := array_append(out_text, 'Добавлен тег: ' || (
        select string_agg(format('«%s»', x), ', ') from unnest(added_t) x
      ));
    end if;
    if cardinality(removed_t) > 0 then
      out_text := array_append(out_text, 'Удалён тег: ' || (
        select string_agg(format('«%s»', x), ', ') from unnest(removed_t) x
      ));
    end if;
  end if;

  if NEW.invite_status is distinct from OLD.invite_status then
    if OLD.invite_status = 'pending' then
      if NEW.invite_status = 'accepted' then
        out_text := array_append(out_text, 'Принял предложение');
      elsif NEW.invite_status = 'tentative' then
        out_text := array_append(out_text, 'Сказал: думаю');
      elsif NEW.invite_status in ('declined', 'none') then
        if actor = OLD.invited_by then
          out_text := array_append(out_text, 'Отозвал предложение');
        else
          out_text := array_append(out_text, 'Отклонил предложение');
        end if;
      end if;
    elsif OLD.invite_status = 'accepted' and NEW.invite_status = 'tentative' then
      out_text := array_append(out_text, 'Изменил ответ: думаю');
    elsif OLD.invite_status = 'tentative' and NEW.invite_status = 'accepted' then
      out_text := array_append(out_text, 'Изменил ответ: принял');
    elsif OLD.invite_status in ('accepted', 'tentative') and NEW.invite_status in ('declined', 'none') then
      out_text := array_append(out_text, 'Отклонил предложение');
    end if;
  end if;

  if cardinality(out_text) > 0 then
    insert into comments(task_id, kind, author, text)
    values (NEW.id, 'audit', actor, array_to_string(out_text, '; '));
  end if;
  return NEW;
end;
$$;

-- Telegram показывает в заголовке Mini App имя бота, а не metadata сайта.
-- Обновляем fallback и русскую локализацию официальным Bot API setMyName.
do $$
declare
  bot_token text;
  request_id bigint;
begin
  select value into bot_token from app_settings where key = 'telegram_bot_token';
  if bot_token is null then return; end if;

  select net.http_post(
    url := 'https://api.telegram.org/bot' || bot_token || '/setMyName',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('name', 'Секретарь Галина'),
    timeout_milliseconds := 15000
  ) into request_id;
  insert into telegram_log(assignee, kind, ok, error)
  values (null, 'bot_name', true, 'fallback pg_net request ' || request_id);

  select net.http_post(
    url := 'https://api.telegram.org/bot' || bot_token || '/setMyName',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('name', 'Секретарь Галина', 'language_code', 'ru'),
    timeout_milliseconds := 15000
  ) into request_id;
  insert into telegram_log(assignee, kind, ok, error)
  values (null, 'bot_name', true, 'ru pg_net request ' || request_id);
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (null, 'bot_name', false, sqlerrm);
end;
$$;
