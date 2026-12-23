-- Use the existing plan guard when installed. The legacy database only
-- needs a guard for these styles, without changing unrelated plans or limits.
BEGIN;
DROP TRIGGER IF EXISTS quickweds_guard_signature_style ON public.weddings;
DO $migration$
DECLARE
    signature_styles constant text[] := ARRAY[
        'cinematic-istudio-lustre',
        'cinematic-istudio-verona',
        'cinematic-istudio-valse',
        'cinematic-istudio-noisette',
        'cinematic-istudio-rotonda',
        'cinematic-istudio-cygne',
        'cinematic-istudio-roseraie',
        'cinematic-istudio-lago',
        'cinematic-istudio-vesper',
        'cinematic-istudio-riviera',
        'cinematic-istudio-couture',
        'cinematic-istudio-aurelia',
        'cinematic-istudio-amara',
        'cinematic-istudio-sienna',
        'cinematic-istudio-peony',
        'cinematic-istudio-rideau-save-the-date',
        'cinematic-istudio-dentelle-save-the-date',
        'cinematic-istudio-verona-save-the-date',
        'cinematic-istudio-noisette-save-the-date',
        'cinematic-istudio-cygne-save-the-date',
        'cinematic-istudio-lago-save-the-date',
        'cinematic-istudio-vesper-save-the-date'
    ];
BEGIN
    IF pg_catalog.to_regclass('quickweds_private.premium_template_styles') IS NOT NULL THEN
        INSERT INTO quickweds_private.premium_template_styles (style)
        SELECT pg_catalog.unnest(signature_styles)
        ON CONFLICT (style) DO NOTHING;
        RETURN;
    END IF;

    CREATE SCHEMA IF NOT EXISTS quickweds_private;
    CREATE OR REPLACE FUNCTION quickweds_private.guard_signature_style()
    RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
    AS $guard$
    BEGIN
        -- Billing protections run before this trigger. Never trust an incoming
        -- paid flag from a client or carry a previous owner's purchase across.
        IF public.is_service_role_caller() AND (NEW.is_premium IS TRUE OR NEW.payment_status = 'paid') THEN
            RETURN NEW;
        END IF;
        IF TG_OP = 'UPDATE' AND NEW.user_id = OLD.user_id
           AND (OLD.is_premium IS TRUE OR OLD.payment_status = 'paid') THEN
            RETURN NEW;
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.user_app_profiles AS profile
            WHERE profile.user_id = NEW.user_id
            AND (profile.is_pro IS TRUE OR profile.payment_status = 'paid')
        ) THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'premium_template_required' USING ERRCODE = '42501';
    END;
    $guard$;
    REVOKE ALL ON FUNCTION quickweds_private.guard_signature_style() FROM PUBLIC, anon, authenticated;

    -- Public resolution on the legacy schema does not depend on is_published.
    EXECUTE pg_catalog.format($trigger$
        CREATE TRIGGER quickweds_guard_signature_style
        AFTER INSERT OR UPDATE OF template, template_style, user_id, planner_only, deleted_at ON public.weddings
        FOR EACH ROW WHEN (
            NEW.deleted_at IS NULL AND NEW.planner_only IS NOT TRUE
            AND NEW.template_style = ANY (%L::text[])
        )
        EXECUTE FUNCTION quickweds_private.guard_signature_style()
    $trigger$, signature_styles);
END;
$migration$;
COMMIT;
