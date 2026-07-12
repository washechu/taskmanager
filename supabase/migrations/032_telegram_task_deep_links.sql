-- м.032 — deep links из событийных Telegram-уведомлений в конкретную задачу.
--
-- Миграция 031 вернула web_app-кнопки, но вела их на корень Mini App.
-- UI уже умеет открывать /tasks?open=<uuid>, поэтому кнопка теперь
-- сразу открывает TaskModal нужной задачи после Mini App auth.

create or replace function _task_web_app_markup(p_task_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  app_url  text;
  task_url text;
begin
  select value into app_url from app_settings where key = 'app_url';
  if app_url is null or app_url !~ '^https://' then
    return null;
  end if;

  task_url := rtrim(app_url, '/') || '/tasks?open=' || p_task_id::text;
  return jsonb_build_object(
    'inline_keyboard', jsonb_build_array(jsonb_build_array(
      jsonb_build_object(
        'text', '📋 Открыть задачу',
        'web_app', jsonb_build_object('url', task_url)
      )
    ))
  );
end;
$$;

-- Новое предложение: callback-ряд + deep-link вторым рядом.
create or replace function _notify_invite_sent()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  target_assignee text;
  target_chat     bigint;
  inviter_name    text;
  body            text;
  kbd             jsonb;
  task_markup     jsonb;
  bot_token       text;
  request_id      bigint;
begin
  if NEW.invite_status <> 'pending' or NEW.invited_by is null then return NEW; end if;

  select a into target_assignee
  from unnest(NEW.assignees) a
  where a <> NEW.invited_by
  limit 1;
  if target_assignee is null then return NEW; end if;

  target_chat := _chat_id_of(target_assignee);
  insert into comments(task_id, kind, author, text)
  values (NEW.id, 'audit', NEW.invited_by, 'Создано предложение');
  if target_chat is null then return NEW; end if;

  inviter_name := _display_name(NEW.invited_by);
  body := '👋 <b>' || inviter_name || '</b> предложил' ||
          case NEW.invited_by when 'galya' then 'а' else '' end ||
          ' тебе задачу' || E'\n\n' ||
          '<b>' || _html_escape(NEW.title) || '</b>';
  if NEW.due_date is not null then
    body := body || E'\n📅 Дедлайн: ' || NEW.due_date;
  end if;
  if NEW.description is not null and length(trim(NEW.description)) > 0 then
    body := body || E'\n\n<i>' || _html_escape(NEW.description) || '</i>';
  end if;

  kbd := jsonb_build_object(
    'inline_keyboard', jsonb_build_array(jsonb_build_array(
      jsonb_build_object('text', '✅', 'callback_data', 'invite:' || NEW.id || ':accept'),
      jsonb_build_object('text', '🤔', 'callback_data', 'invite:' || NEW.id || ':tentative'),
      jsonb_build_object('text', '❌', 'callback_data', 'invite:' || NEW.id || ':decline')
    ))
  );
  task_markup := _task_web_app_markup(NEW.id);
  if task_markup is not null then
    kbd := jsonb_set(
      kbd,
      '{inline_keyboard}',
      (kbd -> 'inline_keyboard') || (task_markup -> 'inline_keyboard')
    );
  end if;

  select value into bot_token from app_settings where key = 'telegram_bot_token';
  if bot_token is null then return NEW; end if;

  select net.http_post(
    url := 'https://api.telegram.org/bot' || bot_token || '/sendMessage',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object(
      'chat_id', target_chat,
      'text', body,
      'parse_mode', 'HTML',
      'reply_markup', kbd
    ),
    timeout_milliseconds := 15000
  ) into request_id;

  insert into telegram_log(assignee, kind, ok, error)
  values (target_assignee, 'invite', true, 'pg_net request ' || request_id);
  return NEW;
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (NULL, 'invite', false, sqlerrm);
  return NEW;
end;
$$;

-- Ответ или отзыв предложения: сохраняем логику м.024.
create or replace function _notify_invite_replied()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  invitee       text;
  invitee_chat  bigint;
  inviter_chat  bigint;
  real_actor    text;
  fem           text;
  verdict       text;
  body          text;
begin
  if OLD.invite_status <> 'pending' then return NEW; end if;
  if NEW.invite_status not in ('accepted', 'tentative', 'declined', 'none') then return NEW; end if;
  if NEW.invited_by is null then return NEW; end if;

  select a into invitee from unnest(OLD.assignees) a where a <> NEW.invited_by limit 1;
  if invitee is null then return NEW; end if;
  real_actor := _actor();

  if real_actor is not null and real_actor = NEW.invited_by
     and NEW.invite_status in ('none', 'declined') then
    invitee_chat := _chat_id_of(invitee);
    if invitee_chat is not null then
      fem := case NEW.invited_by when 'galya' then 'а' else '' end;
      body := '↩️ <b>' || _display_name(NEW.invited_by) || '</b> отозвал' || fem ||
              ' предложение' || E'\n\n<b>' || _html_escape(NEW.title) || '</b>';
      perform _send_telegram(invitee_chat, body, invitee, 'invite_reply', _task_web_app_markup(NEW.id));
    end if;
    return NEW;
  end if;

  inviter_chat := _chat_id_of(NEW.invited_by);
  if inviter_chat is null then return NEW; end if;
  fem := case invitee when 'galya' then 'а' else '' end;
  verdict := case
    when NEW.invite_status = 'accepted'  then '✅ <b>' || _display_name(invitee) || '</b> принял' || fem || ' твоё предложение'
    when NEW.invite_status = 'tentative' then '🤔 <b>' || _display_name(invitee) || '</b> ответил' || fem || ': думаю'
    when NEW.invite_status in ('declined', 'none')
                                         then '❌ <b>' || _display_name(invitee) || '</b> отклонил' || fem || ' твоё предложение'
    else null
  end;
  if verdict is null then return NEW; end if;

  body := verdict || E'\n\n<b>' || _html_escape(NEW.title) || '</b>';
  perform _send_telegram(inviter_chat, body, NEW.invited_by, 'invite_reply', _task_web_app_markup(NEW.id));
  return NEW;
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (NULL, 'invite_reply', false, sqlerrm);
  return NEW;
end;
$$;

-- Завершение общей или делегированной задачи: сохраняем логику м.021.
create or replace function _notify_partner_done()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  actor          text;
  actor_name     text;
  recipient      text;
  recipient_chat bigint;
  body           text;
begin
  if OLD.status = 'done' or NEW.status <> 'done' then return NEW; end if;
  if NEW.category <> 'family' then return NEW; end if;
  actor := _actor();
  if actor is null then return NEW; end if;
  actor_name := _display_name(actor);

  if cardinality(NEW.assignees) >= 2 then
    for recipient in select a from unnest(NEW.assignees) a where a <> actor loop
      recipient_chat := _chat_id_of(recipient);
      if recipient_chat is null then continue; end if;
      body := '✔️ <b>' || actor_name || '</b> закрыл' ||
              case actor when 'galya' then 'а' else '' end ||
              ' общую задачу' || E'\n\n<b>' || _html_escape(NEW.title) || '</b>';
      perform _send_telegram(recipient_chat, body, recipient, 'done', _task_web_app_markup(NEW.id));
    end loop;
    return NEW;
  end if;

  if cardinality(NEW.assignees) = 1
     and NEW.invited_by is not null
     and NEW.invited_by <> actor
     and actor = NEW.assignees[1] then
    recipient_chat := _chat_id_of(NEW.invited_by);
    if recipient_chat is null then return NEW; end if;
    body := '✔️ <b>' || actor_name || '</b> закрыл' ||
            case actor when 'galya' then 'а' else '' end ||
            ' задачу, которую ты делегировал' ||
            case NEW.invited_by when 'galya' then 'а' else '' end ||
            E'\n\n<b>' || _html_escape(NEW.title) || '</b>';
    perform _send_telegram(recipient_chat, body, NEW.invited_by, 'done', _task_web_app_markup(NEW.id));
  end if;
  return NEW;
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (NULL, 'done', false, sqlerrm);
  return NEW;
end;
$$;

-- Новый комментарий: task id берём из comments.task_id.
create or replace function _notify_new_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  task_row       tasks%rowtype;
  recipient      text;
  recipient_chat bigint;
  actor_name     text;
  body           text;
begin
  if NEW.kind <> 'user' then return NEW; end if;
  select * into task_row from tasks where id = NEW.task_id;
  if task_row.id is null then return NEW; end if;
  actor_name := _display_name(NEW.author);

  for recipient in select a from unnest(task_row.assignees) a where a <> NEW.author loop
    recipient_chat := _chat_id_of(recipient);
    if recipient_chat is null then continue; end if;
    body := '💬 <b>' || actor_name || '</b> прокомментировал' ||
            case NEW.author when 'galya' then 'а' else '' end ||
            ' задачу' || E'\n\n<b>' || _html_escape(task_row.title) || '</b>' ||
            E'\n\n<i>«' || _html_escape(NEW.text) || '»</i>';
    perform _send_telegram(recipient_chat, body, recipient, 'comment', _task_web_app_markup(task_row.id));
  end loop;
  return NEW;
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (NULL, 'comment', false, sqlerrm);
  return NEW;
end;
$$;
