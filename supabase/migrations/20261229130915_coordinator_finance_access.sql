-- Accepted coordinators only. All grants start private, including existing invitations.
alter table public.wedding_collaborators
  add column can_manage_finances boolean not null default false;

-- Invitations and grants go through the server. A client must never be able
-- to insert an accepted partner record for itself under an email-based policy.
create function quickweds_private.guard_collaborator_finances()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      raise exception 'Use the invitation service' using errcode = '42501';
    end if;
    if (new.id, new.email, new.wedding_id, new.role, new.can_manage_finances)
       is distinct from (old.id, old.email, old.wedding_id, old.role, old.can_manage_finances) then
      raise exception 'Use the collaborator service' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' or new.role is distinct from 'coordinator'
     or new.status is distinct from 'accepted'
     or (new.id, new.wedding_id, new.email, new.role, new.status)
        is distinct from (old.id, old.wedding_id, old.email, old.role, old.status) then
    new.can_manage_finances := false;
  end if;
  return new;
end;
$$;
revoke all on function quickweds_private.guard_collaborator_finances() from public, anon, authenticated;
create trigger guard_collaborator_finances before insert or update on public.wedding_collaborators
for each row execute function quickweds_private.guard_collaborator_finances();
