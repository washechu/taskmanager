-- м.037 — запрещает менять ответ на назначение после закрытия задачи.
--
-- invite_status сохраняется как история принятия/сомнения, но actionable он
-- только пока сама задача активна (todo / in_progress). Это одинаково
-- защищает Mini App и старые callback-кнопки в Telegram.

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
  task_row     tasks%rowtype;
  updated_row  tasks%rowtype;
  actual_actor text;
begin
  if p_actor not in ('nick', 'galya') then
    return jsonb_build_object('ok', false, 'error', 'invalid actor');
  end if;
  if p_response not in ('accept', 'tentative', 'decline', 'withdraw') then
    return jsonb_build_object('ok', false, 'error', 'invalid response');
  end if;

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
  if task_row.status not in ('todo', 'in_progress') then
    return jsonb_build_object(
      'ok', false,
      'error', 'task is not active',
      'status', task_row.status
    );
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
