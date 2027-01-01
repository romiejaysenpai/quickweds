-- Restore the invitation RPC independently of the other delivery operations.
-- The invite route checks access and passes the applicable plan limit.
begin;

create or replace function public.quickweds_prepare_collaborator(
  p_wedding text, p_email text, p_role text, p_user uuid, p_limit integer
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  invite public.wedding_collaborators;
begin
  -- Serialize checks and writes across all invitations for this wedding.
  perform 1 from public.weddings
    where id = p_wedding and deleted_at is null for update;
  if not found then
    raise exception 'Wedding not found';
  end if;

  select * into invite from public.wedding_collaborators
    where wedding_id = p_wedding and email = p_email for update;
  if found and invite.status = 'accepted' then
    return to_jsonb(invite);
  end if;

  if p_limit is not null and (
    select count(*) from public.wedding_collaborators
      where wedding_id = p_wedding and email <> p_email
  ) >= p_limit then
    raise exception 'collaborator_limit_reached';
  end if;

  if invite.id is null then
    insert into public.wedding_collaborators (wedding_id, email, role, status, invited_by_user_id)
      values (p_wedding, p_email, p_role, 'pending', p_user)
      returning * into invite;
  else
    update public.wedding_collaborators
      set role = p_role, status = 'pending', invited_by_user_id = p_user
      where id = invite.id returning * into invite;
  end if;
  return to_jsonb(invite);
end;
$$;

revoke all on function public.quickweds_prepare_collaborator(text, text, text, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.quickweds_prepare_collaborator(text, text, text, uuid, integer)
  to service_role;

notify pgrst, 'reload schema';
commit;
