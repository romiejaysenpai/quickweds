-- Preserve existing labels while allowing couples to name their own groups.
-- No records or RLS policies change.
alter table public.rsvps drop constraint if exists rsvps_guest_group_check;
alter table public.rsvps add constraint rsvps_guest_group_check
    check (guest_group is null or char_length(guest_group) between 1 and 80) not valid;
alter table public.rsvps validate constraint rsvps_guest_group_check;
