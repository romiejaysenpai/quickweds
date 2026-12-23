-- One active display per wedding. Only the server exchanges the short-lived
-- pairing secret or reads selections. Archiving a wall never touches the album.
begin;

-- Historic installs require a public URL. Private reservation uploads use
-- the validated object path instead and generate signed URLs only on read.
alter table public.wedding_photos alter column cloudinary_url drop not null;

create table if not exists public.photo_walls (
  id uuid primary key default gen_random_uuid(),
  wedding_id text not null unique references public.weddings(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '12 hours'),
  paused boolean not null default false,
  theme text not null default 'rose' check (theme in ('rose','garden','pearl','midnight','film','pop',
    'coast','neon','deco','lilac','editorial','sunset','website')),
  layout text not null default 'spotlight' check (layout in ('spotlight','cinema','scrapbook','heart','arch','duet','grid','cover')),
  motion text not null default 'fade' check (motion in ('fade','left','right','up','down')),
  continuous boolean not null default false check (not continuous or motion <> 'fade'),
  frame text not null default 'original' check (frame in ('original','social','instant','taped')),
  prompt text not null default 'none' check (prompt in ('none','table','smiles','dance','throwback','toast')),
  seconds smallint not null default 8 check (seconds in (5,8,12)),
  hearts integer not null default 0 check (hearts >= 0),
  pair_hash text unique,
  pair_until timestamptz,
  screen_hash text unique,
  invite_code_id uuid references public.photo_sharing_codes(id) on delete set null,
  invite_until timestamptz,
  screen_card jsonb check (screen_card is null or (
    jsonb_typeof(screen_card)='object' and screen_card->>'qr' in ('none','website','photos','seats','wishes')
    and length(screen_card->>'title') between 1 and 54 and length(screen_card->>'message') <= 180
    and jsonb_array_length(screen_card->'wishIds') <= 6)),
  screen_code_id uuid references public.photo_sharing_codes(id) on delete set null,
  featured_id uuid references public.wedding_photos(id) on delete set null,
  check (pair_hash is null or (pair_until is not null and screen_hash is null))
);
create index if not exists photo_walls_featured on public.photo_walls(featured_id) where featured_id is not null;
create index if not exists photo_walls_invite on public.photo_walls(invite_code_id) where invite_code_id is not null;
create index if not exists photo_walls_screen_code on public.photo_walls(screen_code_id) where screen_code_id is not null;

create table if not exists public.photo_wall_items (
  photo_id uuid primary key references public.wedding_photos(id) on delete cascade,
  wall_id uuid not null references public.photo_walls(id) on delete cascade,
  created_at timestamptz not null default now(),
  selected_at timestamptz
);
create index if not exists photo_wall_inbox on public.photo_wall_items(wall_id,created_at desc);
create index if not exists photo_wall_slides on public.photo_wall_items(wall_id,selected_at desc) where selected_at is not null;

alter table public.photo_walls enable row level security;
alter table public.photo_wall_items enable row level security;
revoke all on public.photo_walls, public.photo_wall_items from public, anon, authenticated;
grant select,insert,update,delete on public.photo_walls, public.photo_wall_items to service_role;

-- Take a snapshot of the guest decision at upload completion. A later edit
-- to an album record cannot add an old photo or transfer it to a new show.
create or replace function public.quickweds_wall_submission() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'service_role' and new.storage_bucket = 'quickweds-guest-photos'
      and new.upload_reservation_id is not null and new.upload_source = 'guest_upload'
      and new.metadata->>'wall_consent' = 'true' then
    insert into public.photo_wall_items(wall_id, photo_id)
      select w.id, new.id from public.photo_walls w
      where w.wedding_id = new.wedding_id and w.id::text = new.metadata->>'wall_id'
        and w.expires_at > now() for key share;
  end if;
  return new;
end $$;
revoke all on function public.quickweds_wall_submission() from public,anon,authenticated;
create or replace trigger quickweds_wall_submission after insert on public.wedding_photos
  for each row execute function public.quickweds_wall_submission();

-- A rejection, including a later re-approval, must never restore a slide.
-- The trigger can only remove this photo's display privileges.
create or replace function public.quickweds_wall_clear_selection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.photo_walls set featured_id = null where featured_id = old.id;
  update public.photo_wall_items set selected_at = null where photo_id = old.id and selected_at is not null;
  return new;
end $$;
revoke all on function public.quickweds_wall_clear_selection() from public,anon,authenticated;
create or replace trigger quickweds_wall_clear_selection after update of is_approved,status,metadata on public.wedding_photos
  for each row when (new.is_approved is not true or new.status is distinct from 'approved'
    or new.metadata->>'wall_consent' is distinct from 'true'
    or new.metadata->>'wall_id' is distinct from old.metadata->>'wall_id')
  execute function public.quickweds_wall_clear_selection();

-- Serialize queue edits against the active session. An old host tab cannot
-- mutate a replacement session or select a photo from another wedding.
create or replace function public.quickweds_wall_select(p_wedding text, p_wall uuid, p_photo uuid, p_action text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.photo_walls where id=p_wall and wedding_id=p_wedding and expires_at>now() for update;
  if not found then return 'expired'; end if;
  if p_action='remove' then
    update public.photo_wall_items set selected_at=null where wall_id=p_wall and photo_id=p_photo;
    update public.photo_walls set featured_id=null where id=p_wall and featured_id=p_photo;
    return 'ok';
  end if;
  if not exists (
    select 1 from public.photo_wall_items i join public.wedding_photos p on p.id=i.photo_id
    where i.wall_id=p_wall and i.photo_id=p_photo and p.wedding_id=p_wedding
      and p.storage_bucket='quickweds-guest-photos' and p.is_approved and p.status='approved'
      and p.metadata->>'wall_consent'='true' and p.metadata->>'wall_id'=p_wall::text
      and (p_action='show' or i.selected_at is not null)
  ) then return 'ineligible'; end if;
  if p_action='feature' then
    update public.photo_walls set featured_id=p_photo,invite_until=null,invite_code_id=null,
      screen_card=null,screen_code_id=null where id=p_wall;
  elsif p_action='show' then
    if (select count(*) from public.photo_wall_items where wall_id=p_wall and selected_at is not null)>=100
      then return 'full'; end if;
    update public.photo_wall_items set selected_at=coalesce(selected_at,now()) where wall_id=p_wall and photo_id=p_photo;
  else return 'invalid';
  end if;
  return 'ok';
end $$;

-- Share only the builder settings needed to resolve a website-inspired wall.
-- background_style is optional on older installations.
create or replace function public.quickweds_wall_website(p_wedding text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('template',w.template, 'template_style',w.template_style,
    'motif_color',w.motif_color, 'font_style',w.font_style,
    'section_title_font_style',w.section_title_font_style,
    'background_style',to_jsonb(w)->>'background_style')
  from public.weddings w
  where w.id=p_wedding and w.deleted_at is null and w.planner_only=false;
$$;
revoke all on function public.quickweds_wall_website(text) from public,anon,authenticated;
grant execute on function public.quickweds_wall_website(text) to service_role;

-- Read the live permissions and approved queue in one statement. Only the
-- server receives object paths. The browser gets IDs and display names.
create or replace function public.quickweds_wall_frame(p_screen text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'wedding_id',w.id, 'bride',w.bride_name, 'groom',w.groom_name,
    'paused',state.hidden, 'expires_at',s.expires_at, 'hearts',s.hearts,
    'design',jsonb_build_object('theme',s.theme,'layout',s.layout,'motion',s.motion,
      'continuous',s.continuous,'frame',s.frame,'prompt',s.prompt,'seconds',s.seconds),
    'invite_code',state.invite_code,
    'screen_card',case when not state.hidden and state.invite_code is null and s.screen_card is not null then
      (s.screen_card - 'wishIds') || jsonb_build_object(
        'upload_code',case when s.screen_card->>'qr'='photos' and d.photo_upload_enabled is not false
          and sc.is_active and (sc.expires_at is null or sc.expires_at>now())
          and coalesce(sc.current_uploads,0)<coalesce(sc.max_uploads,1000) then sc.code end,
        'seat_token',case when s.screen_card->>'qr'='seats' and w.seat_finder_enabled is not false
          and (d.is_enabled is not true or d.seat_finder_enabled is not false) then w.public_seat_finder_token end,
        'wishes_enabled',state.wishes_enabled,
        'wishes',case when state.wishes_enabled and s.screen_card->>'kind'='wishes' then coalesce((
          select jsonb_agg(jsonb_build_object('guest_name',left(b.guest_name,36),'message',left(b.message,160)) order by pick.n)
          from jsonb_array_elements_text(s.screen_card->'wishIds') with ordinality pick(id,n)
          join public.guest_book b on b.wedding_id=w.id and b.id::text=pick.id
        ),'[]'::jsonb) else '[]'::jsonb end
      ) end,
    'website',case when s.theme='website' then public.quickweds_wall_website(w.id) end,
    'photos',case when state.hidden or state.invite_code is not null or s.screen_card is not null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,'path',p.cloudinary_public_id,
        'featured',coalesce(s.featured_id=p.id,false)) order by i.selected_at desc,i.photo_id)
      from public.photo_wall_items i join public.wedding_photos p on p.id=i.photo_id
      where i.wall_id=s.id and p.wedding_id=w.id and i.selected_at is not null
        and p.storage_bucket='quickweds-guest-photos' and p.is_approved and p.status='approved'
        and p.metadata->>'wall_consent'='true' and p.metadata->>'wall_id'=s.id::text
    ),'[]'::jsonb) end
  )
  from public.photo_walls s join public.weddings w on w.id=s.wedding_id
  left join public.photo_portal_settings g on g.wedding_id=w.id
  left join public.photo_sharing_codes c on c.id=s.invite_code_id and c.wedding_id=w.id
  left join public.photo_sharing_codes sc on sc.id=s.screen_code_id and sc.wedding_id=w.id
  left join public.wedding_day_settings d on d.wedding_id=w.id
  cross join lateral (select s.paused or coalesce(g.disposable_camera_enabled and g.reveal_datetime>now(),false) as hidden) visibility
  cross join lateral (select visibility.hidden, (d.is_enabled is not true or d.guestbook_enabled is not false)
    and (w.is_thank_you_mode is not true or w.show_guestbook_in_thank_you_mode is not false) as wishes_enabled,
    case when not visibility.hidden and s.invite_until>now()
    and d.photo_upload_enabled is not false and c.is_active and (c.expires_at is null or c.expires_at>now())
    and coalesce(c.current_uploads,0)<coalesce(c.max_uploads,1000) then c.code end as invite_code) state
  where s.screen_hash=p_screen and s.expires_at>now() and w.deleted_at is null and w.planner_only=false;
$$;
revoke all on function public.quickweds_wall_select(text,uuid,uuid,text), public.quickweds_wall_frame(text) from public,anon,authenticated;
grant execute on function public.quickweds_wall_select(text,uuid,uuid,text), public.quickweds_wall_frame(text) to service_role;

-- A lightweight applause counter, never a guest identity or a vote.
create or replace function public.quickweds_wall_heart(p_wedding text,p_wall uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.photo_walls set hearts=hearts+1
    where id=p_wall and wedding_id=p_wedding and not paused and expires_at>now();
  return found;
end $$;
revoke all on function public.quickweds_wall_heart(text,uuid) from public,anon,authenticated;
grant execute on function public.quickweds_wall_heart(text,uuid) to service_role;
commit;
