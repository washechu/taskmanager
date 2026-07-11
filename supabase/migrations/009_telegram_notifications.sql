-- м.009 — Telegram-уведомления, фаза α: базовая схема.
--
-- Восстановлено по docs/notifications.md, webhook/helper из PR α и
-- контрактам миграций 010–030. Production уже содержит эти объекты:
-- эту миграцию следует применять только к новым/пустым окружениям.

-- ─── Привязка Telegram-чата к пользователю ─────────────────────────
create table if not exists telegram_links (
  assignee   text primary key check (assignee in ('nick', 'galya')),
  chat_id    bigint not null,
  username   text,
  created_at timestamptz default now()
);

-- Привязки создаёт webhook через service_role. Клиентского доступа нет.
alter table telegram_links enable row level security;

-- ─── Механика предложений на семейных задачах ──────────────────────
alter table tasks
  add column if not exists invited_by text
    check (invited_by in ('nick', 'galya')),
  add column if not exists invite_status text not null default 'none'
    check (invite_status in ('none', 'pending', 'accepted', 'tentative', 'declined'));

-- ─── Диагностический лог отправок ──────────────────────────────────
create table if not exists telegram_log (
  id         uuid primary key default gen_random_uuid(),
  assignee   text,
  kind       text not null,
  ok         boolean not null,
  error      text,
  created_at timestamptz default now()
);

-- Лог пишет только server-side код/service_role и security definer функции.
alter table telegram_log enable row level security;
