-- м.039 — пользовательские теги с отдельными каталогами для трёх контекстов.

alter table tags drop constraint if exists tags_scope_check;
alter table tags drop constraint if exists tags_name_key;

-- Старый general-каталог становится личным. Ниже он копируется в семейный,
-- чтобы существующие семейные задачи не потеряли цвета и варианты выбора.
update tags set scope = 'personal' where scope = 'general';
alter table tags alter column scope set default 'personal';

alter table tags add constraint tags_scope_check
  check (scope in ('personal', 'family', 'work'));
alter table tags add constraint tags_name_scope_unique unique (name, scope);

insert into tags(name, color, scope)
select name, color, 'family'
from tags
where scope = 'personal'
on conflict (name, scope) do update set color = excluded.color;

-- Встроенный каталог теперь также живёт в БД. ON CONFLICT сохраняет
-- миграцию идемпотентной и выравнивает старые цвета.
insert into tags(name, color, scope)
select fixed.name, fixed.color, contexts.scope
from (values
  ('✈️ Путешествия', 'blue'),
  ('🏠 Дом', 'orange'),
  ('🐶 Чарли', 'green'),
  ('💅 Бьюти', 'purple'),
  ('💊 Здоровье', 'red'),
  ('💰 Финансы', 'orange'),
  ('😎 Выходные', 'yellow'),
  ('🛍️ Шоппинг', 'purple')
) as fixed(name, color)
cross join (values ('personal'), ('family')) as contexts(scope)
on conflict (name, scope) do update set color = excluded.color;

insert into tags(name, color, scope)
values ('💼 Работа', 'gray', 'work')
on conflict (name, scope) do update set color = excluded.color;
