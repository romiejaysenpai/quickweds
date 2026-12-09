BEGIN;
-- Additive only. Apply to staging first; this migration does not activate a price campaign.
CREATE SCHEMA IF NOT EXISTS quickweds_private;
-- Existing RLS helpers in this schema retain their existing USAGE and EXECUTE grants.
CREATE TABLE public.monetization_config (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), version integer NOT NULL DEFAULT 1 CHECK(version>0),
 config jsonb NOT NULL CHECK(jsonb_typeof(config)='object'), updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
INSERT INTO public.monetization_config(config) VALUES ('{"free":{"plannedGuests":50,"seatingTables":3,"guestPhotos":20,"guestEmails":50,"userTriggeredEmails":50,"checklistTasks":25,"budgetItems":10,"vendors":5,"calendarEvents":5,"foodDrinks":5,"honeymoonItems":3,"collaborators":1},"pro":{"plannedGuests":null,"seatingTables":null,"guestPhotos":null},"freeTemplateIds":["classic","minimal","romantic","love-letter","butter-blue","ribbon-romance"],"pricing":{"enabled":false,"regularAmountMinor":85000,"promoAmountMinor":59900,"campaignId":"pro-launch","campaignLabel":"Pro launch offer","promoEnabled":false,"startsAt":null,"endsAt":null},"nurture":{"enabled":true,"promotionCooldownDays":7},"guestWarningRatio":0.8}'::jsonb);
CREATE TABLE public.monetization_config_history (
 version integer PRIMARY KEY, config jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
INSERT INTO public.monetization_config_history(version,config) SELECT version,config FROM public.monetization_config;
CREATE TABLE public.monetization_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_key text UNIQUE,user_id uuid,wedding_id text,
 event_type text NOT NULL CHECK(event_type IN ('upgrade_impression','upgrade_cta_clicked','checkout_attempted','checkout_created','purchase_succeeded','premium_preview')),
 feature text,source text,campaign_id text,config_version integer,scope text CHECK(scope IN ('account','wedding')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX monetization_events_funnel ON public.monetization_events(created_at,event_type);
CREATE INDEX monetization_events_user ON public.monetization_events(user_id,created_at);
CREATE TABLE public.wedding_plan_legacy (
 wedding_id text PRIMARY KEY REFERENCES public.weddings(id) ON DELETE CASCADE,
 planned_guests integer NOT NULL, seating_tables integer NOT NULL, guest_photos integer NOT NULL,
 template text,template_style text,published boolean NOT NULL,premium_features boolean NOT NULL,
 captured_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.weddings ADD COLUMN IF NOT EXISTS hide_quickweds_branding boolean NOT NULL DEFAULT false;
-- Only migration-time values can establish legacy access. Mutable current selections cannot.
INSERT INTO public.wedding_plan_legacy(wedding_id,planned_guests,seating_tables,guest_photos,template,template_style,published,premium_features)
 SELECT w.id,
 (SELECT coalesce(sum(greatest(coalesce((to_jsonb(r)->>'invited_guest_count')::integer,(to_jsonb(r)->>'num_guests')::integer,1),CASE WHEN coalesce((to_jsonb(r)->>'plus_one_allowed')::boolean,false) THEN 2 ELSE 1 END)),0) FROM public.rsvps r WHERE r.wedding_id=w.id),
 (SELECT count(*) FROM public.seating_tables t WHERE t.wedding_id=w.id),
 (SELECT count(*) FROM public.wedding_photos p WHERE p.wedding_id=w.id),
 w.template,w.template_style,coalesce((to_jsonb(w)->>'is_published')::boolean,true),
 NOT coalesce(w.is_premium,false) AND coalesce(w.payment_status,'unpaid') NOT IN ('paid','refunded','disputed')
 AND NOT EXISTS(SELECT 1 FROM public.user_app_profiles p WHERE p.user_id=w.user_id AND (coalesce(p.is_pro,false) OR p.payment_status IN ('paid','refunded','disputed')))
 AND coalesce(to_jsonb(w)->>'public_seat_finder_token','')<>''
 FROM public.weddings w WHERE w.deleted_at IS NULL;
-- Preserve activated wedding-day tools without granting all old Free accounts new paid features.
DO $$ BEGIN
 IF to_regclass('public.wedding_day_settings') IS NOT NULL THEN
  EXECUTE 'UPDATE public.wedding_plan_legacy l SET premium_features=true
   WHERE EXISTS(SELECT 1 FROM public.wedding_day_settings s WHERE s.wedding_id=l.wedding_id AND s.is_enabled)
    AND EXISTS(SELECT 1 FROM public.weddings w WHERE w.id=l.wedding_id AND NOT coalesce(w.is_premium,false) AND coalesce(w.payment_status,''unpaid'') NOT IN (''paid'',''refunded'',''disputed'')
      AND NOT EXISTS(SELECT 1 FROM public.user_app_profiles p WHERE p.user_id=w.user_id AND (coalesce(p.is_pro,false) OR p.payment_status IN (''paid'',''refunded'',''disputed''))))';
 END IF;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['monetization_config','monetization_config_history','monetization_events','wedding_plan_legacy'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION quickweds_private.has_pro(p_wedding text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.weddings w LEFT JOIN public.user_app_profiles p ON p.user_id=w.user_id WHERE w.id=p_wedding AND w.deleted_at IS NULL AND (coalesce(w.is_premium,false) OR coalesce(w.payment_status='paid',false) OR coalesce(p.is_pro,false) OR p.payment_status='paid'));
$$;
-- Optional existing nurture infrastructure keeps its send history and scheduling state.
DO $$ BEGIN
 IF to_regclass('public.marketing_nurture_events') IS NOT NULL THEN
  ALTER TABLE public.marketing_nurture_events ADD COLUMN IF NOT EXISTS stage text;
  ALTER TABLE public.marketing_nurture_events ADD COLUMN IF NOT EXISTS campaign_id text;
  ALTER TABLE public.marketing_nurture_events ADD COLUMN IF NOT EXISTS wedding_id text;
  ALTER TABLE public.marketing_nurture_events ADD COLUMN IF NOT EXISTS config_version integer;
  CREATE INDEX IF NOT EXISTS marketing_nurture_stage_history ON public.marketing_nurture_events(user_id,stage,created_at DESC);
 END IF;
END $$;
-- Purchased capacity is immutable. A later admin policy applies to future purchases only.
-- These records never grant access: current trusted paid status is still required.
CREATE TABLE quickweds_private.pro_plan_entitlements (
 scope text NOT NULL CHECK(scope IN ('account','wedding')), target text NOT NULL,
 limits jsonb NOT NULL, purchased_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scope,target)
);
INSERT INTO quickweds_private.pro_plan_entitlements(scope,target,limits)
 SELECT 'account',user_id::text,'{"plannedGuests":null,"seatingTables":null,"guestPhotos":null}'::jsonb FROM public.user_app_profiles WHERE is_pro OR payment_status='paid';
INSERT INTO quickweds_private.pro_plan_entitlements(scope,target,limits)
 SELECT 'wedding',id,'{"plannedGuests":null,"seatingTables":null,"guestPhotos":null}'::jsonb FROM public.weddings WHERE is_premium OR payment_status='paid';
CREATE OR REPLACE FUNCTION quickweds_private.capture_pro_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE paid boolean; target_id text; entitlement_scope text;
BEGIN
 IF TG_TABLE_NAME='weddings' THEN
  paid:=coalesce(NEW.is_premium,false) OR coalesce(NEW.payment_status='paid',false);target_id:=NEW.id;entitlement_scope:='wedding';
 ELSE
  paid:=coalesce(NEW.is_pro,false) OR coalesce(NEW.payment_status='paid',false);target_id:=NEW.user_id::text;entitlement_scope:='account';
 END IF;
 IF paid THEN
  INSERT INTO quickweds_private.pro_plan_entitlements(scope,target,limits)
   SELECT entitlement_scope,target_id,config->'pro' FROM public.monetization_config WHERE id
   ON CONFLICT(scope,target) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quickweds_capture_pro_capacity AFTER INSERT OR UPDATE OF is_premium,payment_status ON public.weddings FOR EACH ROW EXECUTE FUNCTION quickweds_private.capture_pro_capacity();
CREATE TRIGGER quickweds_capture_pro_capacity AFTER INSERT OR UPDATE OF is_pro,payment_status ON public.user_app_profiles FOR EACH ROW EXECUTE FUNCTION quickweds_private.capture_pro_capacity();
CREATE OR REPLACE FUNCTION quickweds_private.limit_for(p_wedding text,p_key text) RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg jsonb; lim integer; legacy integer; purchased record; has_snapshot boolean:=false; promised integer:=0;
BEGIN
 SELECT config INTO cfg FROM public.monetization_config WHERE id;
 IF quickweds_private.has_pro(p_wedding) THEN
  IF p_key IN ('plannedGuests','seatingTables','guestPhotos') THEN
   FOR purchased IN
    SELECT e.limits FROM quickweds_private.pro_plan_entitlements e JOIN public.weddings w ON w.id=p_wedding
    LEFT JOIN public.user_app_profiles p ON p.user_id=w.user_id
    WHERE (e.scope='wedding' AND e.target=w.id AND (w.is_premium OR w.payment_status='paid'))
       OR (e.scope='account' AND e.target=w.user_id::text AND (p.is_pro OR p.payment_status='paid'))
   LOOP
    has_snapshot:=true;
    IF purchased.limits->>p_key IS NULL THEN RETURN NULL; END IF;
    promised:=greatest(promised,(purchased.limits->>p_key)::integer);
   END LOOP;
   IF has_snapshot THEN RETURN promised; END IF;
   RETURN (cfg->'pro'->>p_key)::integer;
  END IF;
  RETURN NULL;
 END IF;
 lim:=(cfg->'free'->>p_key)::integer;
 SELECT CASE p_key WHEN 'plannedGuests' THEN planned_guests WHEN 'seatingTables' THEN seating_tables WHEN 'guestPhotos' THEN guest_photos ELSE 0 END INTO legacy FROM public.wedding_plan_legacy WHERE wedding_id=p_wedding;
 RETURN greatest(lim,coalesce(legacy,0));
END $$;
CREATE OR REPLACE FUNCTION public.quickweds_plan_status(p_wedding text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE old public.wedding_plan_legacy; guests integer; tables integer; photos integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.weddings WHERE id=p_wedding AND deleted_at IS NULL) THEN RETURN NULL; END IF;
 SELECT * INTO old FROM public.wedding_plan_legacy WHERE wedding_id=p_wedding;
 SELECT coalesce(sum(greatest(coalesce((to_jsonb(r)->>'invited_guest_count')::integer,(to_jsonb(r)->>'num_guests')::integer,1),CASE WHEN coalesce(r.plus_one_allowed,false) THEN 2 ELSE 1 END)),0) INTO guests FROM public.rsvps r WHERE wedding_id=p_wedding;
 SELECT count(*) INTO tables FROM public.seating_tables WHERE wedding_id=p_wedding;
 SELECT (SELECT count(*) FROM public.wedding_photos WHERE wedding_id=p_wedding)+(SELECT count(*) FROM public.photo_upload_reservations WHERE wedding_id=p_wedding AND state='reserved') INTO photos;
 RETURN jsonb_build_object('hasPro',quickweds_private.has_pro(p_wedding),'legacy',old.wedding_id IS NOT NULL,'premiumFeatures',coalesce(old.premium_features,false),'legacyTemplate',jsonb_build_object('template',old.template,'template_style',old.template_style,'published',old.published),'limits',jsonb_build_object('plannedGuests',quickweds_private.limit_for(p_wedding,'plannedGuests'),'seatingTables',quickweds_private.limit_for(p_wedding,'seatingTables'),'guestPhotos',quickweds_private.limit_for(p_wedding,'guestPhotos')),'usage',jsonb_build_object('plannedGuests',guests,'seatingTables',tables,'guestPhotos',photos));
END $$;
CREATE OR REPLACE FUNCTION public.quickweds_save_monetization_config(p_config jsonb,p_version integer,p_user uuid) RETURNS public.monetization_config LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE saved public.monetization_config; k text;
BEGIN
 IF jsonb_typeof(p_config)<>'object' OR jsonb_typeof(p_config->'free')<>'object' OR jsonb_typeof(p_config->'pro')<>'object' OR jsonb_typeof(p_config->'freeTemplateIds')<>'array' THEN RAISE EXCEPTION 'Invalid plan configuration'; END IF;
 FOREACH k IN ARRAY ARRAY['plannedGuests','seatingTables','guestPhotos','guestEmails','userTriggeredEmails','checklistTasks','budgetItems','vendors','calendarEvents','foodDrinks','honeymoonItems','collaborators'] LOOP
  IF coalesce(p_config->'free'->>k,'') !~ '^[0-9]{1,7}$' OR (p_config->'free'->>k)::integer<1 THEN RAISE EXCEPTION 'Invalid Free plan limit %',k; END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['plannedGuests','seatingTables','guestPhotos'] LOOP
  IF p_config->'pro'->k IS NULL OR (p_config->'pro'->k<>'null'::jsonb AND (coalesce(p_config->'pro'->>k,'') !~ '^[0-9]{1,7}$' OR (p_config->'pro'->>k)::integer<(p_config->'free'->>k)::integer)) THEN RAISE EXCEPTION 'Invalid Pro plan limit %',k; END IF;
 END LOOP;
 UPDATE public.monetization_config SET config=p_config,version=version+1,updated_at=now(),updated_by=p_user WHERE id AND version=p_version RETURNING * INTO saved;
 IF NOT FOUND THEN RAISE EXCEPTION 'configuration_version_conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO public.monetization_config_history(version,config,updated_at,updated_by) VALUES(saved.version,saved.config,saved.updated_at,saved.updated_by);
 RETURN saved;
END $$;
-- Quotas run inside the write transaction and serialize by wedding, including direct Supabase writes.
CREATE OR REPLACE FUNCTION quickweds_private.guard_guest_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE added integer; total integer; lim integer; before_size integer:=0; after_size integer;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.wedding_id IS DISTINCT FROM OLD.wedding_id THEN RAISE EXCEPTION 'Guest wedding cannot be reassigned' USING ERRCODE='42501'; END IF;
  before_size:=greatest(coalesce(OLD.invited_guest_count,OLD.num_guests,1),CASE WHEN OLD.plus_one_allowed THEN 2 ELSE 1 END);
 END IF;
 after_size:=greatest(coalesce(NEW.invited_guest_count,NEW.num_guests,1),CASE WHEN NEW.plus_one_allowed THEN 2 ELSE 1 END);
 added:=after_size-before_size;
 IF added<=0 THEN RETURN NEW; END IF;
 -- A new public RSVP is never rejected by an organizer's planning allowance.
 -- Untrusted browser callers cannot use manual_entry=false to evade the quota.
 IF TG_OP='INSERT' AND NOT coalesce(NEW.manual_entry,false) AND public.is_service_role_caller() THEN RETURN NEW; END IF;
 lim:=quickweds_private.limit_for(NEW.wedding_id,'plannedGuests'); IF lim IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('qw-plan:'||NEW.wedding_id,0));
 SELECT coalesce(sum(greatest(coalesce(invited_guest_count,num_guests,1),CASE WHEN plus_one_allowed THEN 2 ELSE 1 END)),0) INTO total FROM public.rsvps WHERE wedding_id=NEW.wedding_id;
 IF total+added>lim THEN RAISE EXCEPTION 'planned_guest_limit_reached' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quickweds_guard_guest_quota BEFORE INSERT OR UPDATE ON public.rsvps FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_guest_quota();
CREATE OR REPLACE FUNCTION quickweds_private.guard_seating_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE lim integer; used integer;
BEGIN
 IF TG_OP='UPDATE' THEN IF NEW.wedding_id IS DISTINCT FROM OLD.wedding_id THEN RAISE EXCEPTION 'Table wedding cannot be reassigned' USING ERRCODE='42501'; END IF; RETURN NEW; END IF;
 lim:=quickweds_private.limit_for(NEW.wedding_id,'seatingTables'); IF lim IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('qw-plan:'||NEW.wedding_id,0));
 SELECT count(*) INTO used FROM public.seating_tables WHERE wedding_id=NEW.wedding_id;
 IF used>=lim THEN RAISE EXCEPTION 'seating_table_limit_reached'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER quickweds_guard_seating_quota BEFORE INSERT OR UPDATE ON public.seating_tables FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_seating_quota();
-- Reservations count at allocation time. Completion swaps a reservation for a photo without consuming two places.
CREATE OR REPLACE FUNCTION quickweds_private.guard_photo_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE lim integer; used integer;
BEGIN
 IF TG_OP='UPDATE' AND NEW.wedding_id IS DISTINCT FROM OLD.wedding_id THEN RAISE EXCEPTION 'Photo wedding cannot be reassigned' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='photo_upload_reservations' THEN
  IF NEW.state<>'reserved' OR (TG_OP='UPDATE' AND OLD.state='reserved') THEN RETURN NEW; END IF;
 ELSE
  IF TG_OP='UPDATE' THEN RETURN NEW; END IF;
  IF NEW.upload_reservation_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.photo_upload_reservations r WHERE r.id=NEW.upload_reservation_id AND r.wedding_id=NEW.wedding_id AND r.state='reserved') THEN RETURN NEW; END IF;
 END IF;
 lim:=quickweds_private.limit_for(NEW.wedding_id,'guestPhotos'); IF lim IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('qw-plan:'||NEW.wedding_id,0));
 SELECT (SELECT count(*) FROM public.wedding_photos WHERE wedding_id=NEW.wedding_id)+(SELECT count(*) FROM public.photo_upload_reservations WHERE wedding_id=NEW.wedding_id AND state='reserved') INTO used;
 IF used>=lim THEN RAISE EXCEPTION 'guest_photo_limit_reached'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER quickweds_guard_photo_quota BEFORE INSERT OR UPDATE ON public.photo_upload_reservations FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_photo_quota();
CREATE TRIGGER quickweds_guard_photo_quota BEFORE INSERT OR UPDATE ON public.wedding_photos FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_photo_quota();

-- A private catalog closes direct-client premium style publication bypasses.
CREATE TABLE quickweds_private.premium_template_styles(style text PRIMARY KEY);
INSERT INTO quickweds_private.premium_template_styles(style) VALUES
 ('amalfi-limoni'),
 ('ambra'),
 ('azzurra'),
 ('beach'),
 ('beige-editorial-neutral'),
 ('boarding-pass'),
 ('burgundy-silver-tray'),
 ('butter-blue-envelope'),
 ('chinoiserie-toile'),
 ('cinematic-amalfi'),
 ('cinematic-amalfi-save-the-date'),
 ('cinematic-blush-toile-save-the-date'),
 ('cinematic-bordeaux-jewel'),
 ('cinematic-bordeaux-jewel-save-the-date'),
 ('cinematic-burgundy-envelope-save-the-date'),
 ('cinematic-cloud-garden'),
 ('cinematic-dune-and-moon'),
 ('cinematic-dusty-blue-save-the-date'),
 ('cinematic-embroidered-garden'),
 ('cinematic-embroidered-garden-save-the-date'),
 ('cinematic-emerald-lace'),
 ('cinematic-emerald-lace-save-the-date'),
 ('cinematic-enchanted-forest'),
 ('cinematic-enchanted-sketchbook'),
 ('cinematic-friendsgiving-table'),
 ('cinematic-ivory-chateau'),
 ('cinematic-ivory-chateau-save-the-date'),
 ('cinematic-ivory-seal'),
 ('cinematic-ivory-seal-save-the-date'),
 ('cinematic-lilac-save-the-date'),
 ('cinematic-merlot-save-the-date'),
 ('cinematic-midnight-seal'),
 ('cinematic-midnight-seal-save-the-date'),
 ('cinematic-moonlit-rose'),
 ('cinematic-navy-toile-save-the-date'),
 ('cinematic-navy-velvet'),
 ('cinematic-navy-velvet-save-the-date'),
 ('cinematic-oliveto'),
 ('cinematic-oliveto-save-the-date'),
 ('cinematic-painted-sky'),
 ('cinematic-painted-sky-save-the-date'),
 ('cinematic-pearl-and-sage-save-the-date'),
 ('cinematic-pearl-lace'),
 ('cinematic-pearl-lace-save-the-date'),
 ('cinematic-petal-paper'),
 ('cinematic-premiere-night'),
 ('cinematic-rose-and-sage-save-the-date'),
 ('cinematic-rose-gate'),
 ('cinematic-rose-gate-save-the-date'),
 ('cinematic-rosette'),
 ('cinematic-rosette-save-the-date'),
 ('cinematic-sage-and-sky-save-the-date'),
 ('cinematic-sage-whisper-save-the-date'),
 ('cinematic-satin-ribbon'),
 ('cinematic-satin-ribbon-save-the-date'),
 ('cinematic-secret-garden'),
 ('cinematic-secret-garden-save-the-date'),
 ('cinematic-shadowbox-diorama'),
 ('cinematic-sky-blue-save-the-date'),
 ('cinematic-something-blue'),
 ('cinematic-something-blue-save-the-date'),
 ('cinematic-velvet'),
 ('cinematic-velvet-bow-save-the-date'),
 ('cinematic-velvet-save-the-date'),
 ('cinematic-vineyard'),
 ('cinematic-wildflower-harvest'),
 ('cinematic-winter-tale'),
 ('cinematic-wisteria'),
 ('cinematic-wisteria-save-the-date'),
 ('cloe'),
 ('coastal-shell-lace'),
 ('colorful-bloom-summer'),
 ('delft-blue-coastal'),
 ('disco-floral'),
 ('dora'),
 ('dutch-still-life'),
 ('ella'),
 ('enchanted-garden-blue'),
 ('fine-art-garden'),
 ('fiorella'),
 ('flora'),
 ('flora-burgundy'),
 ('floral-romance-sketch'),
 ('garden-green-botanical'),
 ('heirloom-lace-espresso'),
 ('heirloom-navy'),
 ('indian-splendor'),
 ('isla'),
 ('italian-burgundy'),
 ('italian-flatlay-terracotta'),
 ('kyoto-washi'),
 ('laurel'),
 ('lavender-sage-floral'),
 ('luisa'),
 ('marisol'),
 ('midnight-velvet'),
 ('mocha-mousse'),
 ('old-money-black'),
 ('old-money-black-invitation'),
 ('old-money-burgundy'),
 ('old-money-monogram'),
 ('old-money-olive'),
 ('parisian-bow'),
 ('pearls-and-pears'),
 ('petal-sage-preppy'),
 ('polaroid-keepsake'),
 ('pressed-wildflower'),
 ('retro-checkered'),
 ('secret-garden-postcards'),
 ('sofia-card'),
 ('sofia-gold'),
 ('sofia-sand'),
 ('swan-lace-sage'),
 ('tropical-aloha'),
 ('villa-toscana'),
 ('vintage-ivory-suite'),
 ('vintage-photobooth'),
 ('wedding-gazette'),
 ('western-desert-romance'),
 ('yellow-floral-envelope');

CREATE OR REPLACE FUNCTION quickweds_private.guard_wedding_plan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg jsonb; entitled boolean; legacy public.wedding_plan_legacy;
BEGIN
 SELECT config INTO cfg FROM public.monetization_config WHERE id;
 SELECT * INTO legacy FROM public.wedding_plan_legacy WHERE wedding_id=NEW.id;
 entitled:=quickweds_private.has_pro(NEW.id);
 IF TG_OP='INSERT' THEN
  entitled:=EXISTS(SELECT 1 FROM public.user_app_profiles p WHERE p.user_id=NEW.user_id AND (public.is_service_role_caller() OR NEW.user_id=auth.uid()) AND (p.is_pro OR p.payment_status='paid'));
 END IF;
 -- NEW billing values are trusted only for server callers. The older billing guard runs later alphabetically.
 IF public.is_service_role_caller() AND (NEW.is_premium OR NEW.payment_status='paid') THEN entitled:=true; END IF;
 IF coalesce(NEW.hide_quickweds_branding,false) AND NOT entitled AND NOT coalesce(legacy.premium_features,false) THEN
  RAISE EXCEPTION 'branding_removal_requires_pro';
 END IF;
 IF coalesce(NEW.is_published,true) AND NOT entitled AND NOT (
  coalesce(legacy.published,false) AND NEW.template IS NOT DISTINCT FROM legacy.template AND coalesce(NEW.template_style,'default')=coalesce(legacy.template_style,'default')
 ) AND (
  NOT coalesce((cfg->'freeTemplateIds') ? coalesce(NEW.template,'classic'),false)
  OR EXISTS(SELECT 1 FROM quickweds_private.premium_template_styles WHERE style=NEW.template_style)
 ) THEN RAISE EXCEPTION 'premium_template_required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quickweds_guard_wedding_plan BEFORE INSERT OR UPDATE ON public.weddings FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_wedding_plan();
CREATE OR REPLACE FUNCTION quickweds_private.guard_wedding_day_plan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.wedding_id IS DISTINCT FROM OLD.wedding_id THEN RAISE EXCEPTION 'Wedding day settings cannot be reassigned' USING ERRCODE='42501'; END IF;
 IF NEW.is_enabled AND NOT quickweds_private.has_pro(NEW.wedding_id) AND NOT EXISTS(SELECT 1 FROM public.wedding_plan_legacy WHERE wedding_id=NEW.wedding_id AND premium_features) THEN RAISE EXCEPTION 'wedding_day_requires_pro'; END IF;
 RETURN NEW;
END $$;
DO $$ BEGIN
 IF to_regclass('public.wedding_day_settings') IS NOT NULL THEN
  EXECUTE 'CREATE TRIGGER quickweds_guard_wedding_day_plan BEFORE INSERT OR UPDATE ON public.wedding_day_settings FOR EACH ROW EXECUTE FUNCTION quickweds_private.guard_wedding_day_plan()';
 END IF;
END $$;
-- Snapshot account eligibility once, before new conversion events can arrive.
CREATE TABLE quickweds_private.monetization_cohort (
 user_id uuid PRIMARY KEY, was_paid boolean NOT NULL, captured_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO quickweds_private.monetization_cohort(user_id,was_paid)
 SELECT p.user_id,coalesce(p.is_pro,false) OR coalesce(p.payment_status='paid',false) OR EXISTS(SELECT 1 FROM public.weddings w WHERE w.user_id=p.user_id AND (coalesce(w.is_premium,false) OR w.payment_status='paid'))
 FROM public.user_app_profiles p WHERE coalesce(to_jsonb(p)->>'account_type','')<>'supplier';
CREATE OR REPLACE FUNCTION public.quickweds_monetization_report() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH reporting_window AS (SELECT greatest(now()-interval '30 days',(SELECT min(updated_at) FROM public.monetization_config_history)) AS since),
 events AS (SELECT e.* FROM public.monetization_events e,reporting_window w WHERE e.created_at>=w.since),
 eligible AS (
  SELECT c.user_id FROM quickweds_private.monetization_cohort c WHERE NOT c.was_paid
  UNION
  SELECT p.user_id FROM public.user_app_profiles p WHERE coalesce(to_jsonb(p)->>'account_type','')<>'supplier' AND NOT EXISTS(SELECT 1 FROM quickweds_private.monetization_cohort c WHERE c.user_id=p.user_id)
 ), first_paid AS (SELECT user_id,min(created_at) AS purchased FROM public.monetization_events WHERE event_type='purchase_succeeded' GROUP BY user_id),
 cohort AS (SELECT e.user_id FROM eligible e LEFT JOIN first_paid f USING(user_id),reporting_window w WHERE f.purchased IS NULL OR f.purchased>=w.since),
 converted AS (SELECT DISTINCT e.user_id FROM events e JOIN cohort c USING(user_id) WHERE event_type='purchase_succeeded'),
 count_rows AS (SELECT event_type,count(*)::integer AS n FROM events GROUP BY event_type),
 source_rows AS (SELECT coalesce(source,'direct') AS source,count(DISTINCT user_id)::integer AS purchases FROM events WHERE event_type='purchase_succeeded' GROUP BY coalesce(source,'direct'))
 SELECT jsonb_build_object('counts',jsonb_build_object(
  'upgrade_impression',coalesce((SELECT n FROM count_rows WHERE event_type='upgrade_impression'),0),
  'upgrade_cta_clicked',coalesce((SELECT n FROM count_rows WHERE event_type='upgrade_cta_clicked'),0),
  'checkout_attempted',coalesce((SELECT n FROM count_rows WHERE event_type='checkout_attempted'),0),
  'checkout_created',coalesce((SELECT n FROM count_rows WHERE event_type='checkout_created'),0),
  'purchase_succeeded',coalesce((SELECT n FROM count_rows WHERE event_type='purchase_succeeded'),0)),
  'eligibleFreeAccounts',(SELECT count(*) FROM cohort),'convertedAccounts',(SELECT count(*) FROM converted),
  'conversionRate',coalesce((SELECT count(*) FROM converted)::numeric/nullif((SELECT count(*) FROM cohort),0),0),
  'bySource',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM source_rows s),'[]'::jsonb),
  'windowStart',(SELECT since FROM reporting_window),'cohort','Accounts Free at rollout plus new accounts; excludes accounts converted before the reporting window');
$$;
REVOKE ALL ON FUNCTION public.quickweds_monetization_report() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.quickweds_monetization_report() TO service_role;

-- Only server APIs may read entitlement snapshots, events, or change configuration.
REVOKE ALL ON FUNCTION quickweds_private.has_pro(text),quickweds_private.limit_for(text,text),quickweds_private.guard_guest_quota(),quickweds_private.guard_seating_quota(),quickweds_private.guard_photo_quota(),quickweds_private.guard_wedding_plan(),quickweds_private.guard_wedding_day_plan(),quickweds_private.capture_pro_capacity() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON quickweds_private.premium_template_styles,quickweds_private.monetization_cohort,quickweds_private.pro_plan_entitlements FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA quickweds_private TO service_role;
GRANT EXECUTE ON FUNCTION quickweds_private.has_pro(text),quickweds_private.limit_for(text,text) TO service_role;
REVOKE ALL ON FUNCTION public.quickweds_plan_status(text),public.quickweds_save_monetization_config(jsonb,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.quickweds_plan_status(text),public.quickweds_save_monetization_config(jsonb,integer,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
