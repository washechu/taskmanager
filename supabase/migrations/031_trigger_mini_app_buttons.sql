-- м.031 — кнопки перехода в Mini App для событийных Telegram-уведомлений.
--
-- В м.019/021 обычные URL-кнопки были удалены: Telegram открывал webview без
-- Supabase-сессии. После появления /api/telegram/auth (Mini App initData →
-- штатная Supabase session) возвращаем кнопки именно как `web_app`, чтобы
-- Telegram передавал подписанный initData.
--
-- Дайджесты и технические сообщения не меняем. Кнопка добавляется для:
--   • invite          — новое предложение (ряд под callback-кнопками);
--   • invite_reply    — ответ/отзыв предложения;
--   • done            — партнёр завершил задачу;
--   • comment         — новый комментарий.
--
-- Зависит от м.018 (единственная 5-арная _send_telegram), м.021
-- (_notify_invite_sent без URL-кнопки) и м.030 + Mini App auth в приложении.

-- ─── 1. Общий sender: web_app-кнопка для событийных kind ───────────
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
  bot_token       text;
  app_url         text;
  request_id      bigint;
  payload         jsonb;
  effective_markup jsonb := p_reply_markup;
begin
  select value into bot_token from app_settings where key = 'telegram_bot_token';

  if bot_token is null then
    insert into telegram_log(assignee, kind, ok, error)
    values (p_assignee, p_kind, false, 'telegram_bot_token не задан в app_settings');
    return;
  end if;

  if effective_markup is null
     and p_kind in ('invite_reply', 'done', 'comment') then
    select value into app_url from app_settings where key = 'app_url';
    if app_url ~ '^https://' then
      effective_markup := jsonb_build_object(
        'inline_keyboard', jsonb_build_array(jsonb_build_array(
          jsonb_build_object(
            'text', '📋 Открыть планировщик',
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

-- ─── 2. Новое предложение: callback-ряд + web_app-ряд ──────────────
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
  bot_token       text;
  app_url         text;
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

  select value into app_url from app_settings where key = 'app_url';
  if app_url ~ '^https://' then
    kbd := jsonb_set(
      kbd,
      '{inline_keyboard}',
      (kbd -> 'inline_keyboard') || jsonb_build_array(jsonb_build_array(
        jsonb_build_object(
          'text', '📋 Открыть планировщик',
          'web_app', jsonb_build_object('url', app_url)
        )
      ))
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
