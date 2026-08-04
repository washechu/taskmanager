-- м.040 — безопасное удаление тега вместе со ссылками из задач его контекста.

create or replace function delete_tag_and_unlink(p_tag_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_name text;
  v_scope text;
begin
  select tag.name, tag.scope
    into v_name, v_scope
  from public.tags as tag
  where tag.id = p_tag_id
  for update;

  if not found then return; end if;

  update public.tasks as task
  set tags = array_remove(task.tags, v_name),
      updated_at = now()
  where task.category = v_scope
    and task.tags @> array[v_name]::text[];

  delete from public.tags where id = p_tag_id;
end;
$$;

revoke all on function delete_tag_and_unlink(uuid) from public, anon;
grant execute on function delete_tag_and_unlink(uuid) to authenticated, service_role;

comment on function delete_tag_and_unlink(uuid) is
  'Deletes one contextual tag and removes its name from tasks in the same context, subject to caller RLS.';
