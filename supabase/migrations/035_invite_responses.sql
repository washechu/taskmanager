-- м.035 — единый атомарный сценарий ответа на приглашение.
--
-- Раньше бот отвечал через RPC, а мини-апп напрямую обновлял tasks. Из-за
-- этого клиент показывал оптимистичный результат даже при ошибке UPDATE,
-- после перечитывания карточка откатывалась, а Telegram-триггер не всегда
-- понимал, кто именно ответил. Теперь и бот, и UI используют одну функцию.

create or replace function respond_to_invite_rpc(
  p_task_id  uuid,
  p_response text,
  p_actor    text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  task_row    tasks%rowtype;
  updated_row tasks%rowtype;
  actual_actor text;
begin
  if p_actor not in ('nick', 'galya') then
    return jsonb_build_object('ok', false, 'error', 'invalid actor');
  end if;
  if p_response not in ('accept', 'tentative', 'decline', 'withdraw') then
    return jsonb_build_object('ok', false, 'error', 'invalid response');
  end if;

  -- В мини-аппе нельзя отвечать от имени партнёра. service_role нужен
  -- Telegram webhook: там личность уже определяется по chat_id.
  if auth.role() = 'authenticated' then
    actual_actor := _actor();
    if actual_actor is null or actual_actor <> p_actor then
      return jsonb_build_object('ok', false, 'error', 'actor mismatch');
    end if;
  elsif auth.role() <> 'service_role' then
    return jsonb_build_object('ok', false, 'error', 'authentication required');
  end if;

  perform set_config('app.actor', p_actor, true);

  select * into task_row from tasks where id = p_task_id for update;
  if task_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'task not found');
  end if;
  if task_row.invited_by is null then
    return jsonb_build_object('ok', false, 'error', 'invitation not found');
  end if;

  if p_response = 'withdraw' then
    if p_actor <> task_row.invited_by or task_row.invite_status <> 'pending' then
      return jsonb_build_object('ok', false, 'error', 'cannot withdraw invitation');
    end if;

    update tasks
       set invite_status = 'none',
           assignees = array[task_row.invited_by]::text[],
           status = 'paused',
           updated_at = now()
     where id = p_task_id
     returning * into updated_row;
  else
    if p_actor = task_row.invited_by then
      return jsonb_build_object('ok', false, 'error', 'cannot respond to own invitation');
    end if;
    if not (p_actor = any(task_row.assignees)) then
      return jsonb_build_object('ok', false, 'error', 'not invited');
    end if;
    if task_row.invite_status not in ('pending', 'accepted', 'tentative') then
      return jsonb_build_object('ok', false, 'error', 'invitation is closed');
    end if;

    if p_response = 'accept' then
      update tasks
         set invite_status = 'accepted', updated_at = now()
       where id = p_task_id
       returning * into updated_row;
    elsif p_response = 'tentative' then
      update tasks
         set invite_status = 'tentative', updated_at = now()
       where id = p_task_id
       returning * into updated_row;
    else
      update tasks
         set invite_status = 'none',
             assignees = array[task_row.invited_by]::text[],
             status = 'paused',
             updated_at = now()
       where id = p_task_id
       returning * into updated_row;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'response', p_response,
    'task', to_jsonb(updated_row)
  );
end;
$$;

revoke all on function respond_to_invite_rpc(uuid, text, text) from public;
grant execute on function respond_to_invite_rpc(uuid, text, text) to authenticated, service_role;

-- Новое имя продукта в общей кнопке событийных уведомлений.
create or replace function _send_telegram(
  p_chat_id      bigint,
  p_text         text,
  p_assignee     text,
  p_kind         text,
  p_reply_markup jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  bot_token        text;
  app_url          text;
  request_id       bigint;
  payload          jsonb;
  effective_markup jsonb := p_reply_markup;
begin
  select value into bot_token from app_settings where key = 'telegram_bot_token';

  if bot_token is null then
    insert into telegram_log(assignee, kind, ok, error)
    values (p_assignee, p_kind, false, 'telegram_bot_token не задан в app_settings');
    return;
  end if;

  if effective_markup is null and p_kind in ('invite_reply', 'done', 'comment') then
    select value into app_url from app_settings where key = 'app_url';
    if app_url ~ '^https://' then
      effective_markup := jsonb_build_object(
        'inline_keyboard', jsonb_build_array(jsonb_build_array(
          jsonb_build_object(
            'text', 'Открыть секретаря',
            'web_app', jsonb_build_object('url', app_url)
          )
        ))
      );
    end if;
  end if;

  payload := jsonb_build_object(
    'chat_id', p_chat_id,
    'text', p_text,
    'parse_mode', 'HTML'
  );
  if effective_markup is not null then
    payload := payload || jsonb_build_object('reply_markup', effective_markup);
  end if;

  select net.http_post(
    url := 'https://api.telegram.org/bot' || bot_token || '/sendMessage',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := payload,
    timeout_milliseconds := 15000
  ) into request_id;

  insert into telegram_log(assignee, kind, ok, error)
  values (p_assignee, p_kind, true, 'pg_net request ' || request_id);
exception when others then
  insert into telegram_log(assignee, kind, ok, error)
  values (p_assignee, p_kind, false, sqlerrm);
end;
$$;

-- Уведомляем инициатора не только о первом ответе, но и если приглашённый
-- позднее сменил «Думаю» на «Принять» (или наоборот) либо отказался.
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
  if OLD.invite_status not in ('pending', 'accepted', 'tentative') then return NEW; end if;
  if NEW.invite_status not in ('accepted', 'tentative', 'declined', 'none') then return NEW; end if;
  if NEW.invited_by is null then return NEW; end if;

  select a into invitee from unnest(OLD.assignees) a where a <> NEW.invited_by limit 1;
  if invitee is null then return NEW; end if;
  real_actor := _actor();

  if OLD.invite_status = 'pending'
     and real_actor = NEW.invited_by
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

  -- Любые остальные допустимые переходы выполняет приглашённый.
  if real_actor is distinct from invitee then return NEW; end if;
  inviter_chat := _chat_id_of(NEW.invited_by);
  if inviter_chat is null then return NEW; end if;
  fem := case invitee when 'galya' then 'а' else '' end;

  verdict := case
    when NEW.invite_status = 'accepted' and OLD.invite_status = 'tentative'
      then '✅ <b>' || _display_name(invitee) || '</b> изменил' || fem || ' ответ: принимаю'
    when NEW.invite_status = 'accepted'
      then '✅ <b>' || _display_name(invitee) || '</b> принял' || fem || ' твоё предложение'
    when NEW.invite_status = 'tentative' and OLD.invite_status = 'accepted'
      then '🤔 <b>' || _display_name(invitee) || '</b> изменил' || fem || ' ответ: думаю'
    when NEW.invite_status = 'tentative'
      then '🤔 <b>' || _display_name(invitee) || '</b> ответил' || fem || ': думаю'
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
