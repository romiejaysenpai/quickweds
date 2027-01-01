-- Register these designs in the plan catalog, or reuse the existing
-- Signature purchase check on installations without the plan catalog.
DO $migration$
DECLARE
    styles constant text[] := ARRAY[
        'cinematic-blue-hour',
        'cinematic-paper-studio',
        'cinematic-cinema-club',
        'cinematic-moonlit-fable',
        'cinematic-velvet-coronation',
        'cinematic-candlelight-passage',
        'cinematic-firefly-vows',
        'cinematic-azure-reverie',
        'cinematic-passport-to-always',
        'cinematic-the-vow-gazette',
        'cinematic-confetti-post',
        'forever-on-vinyl',
        'lucky-in-love',
        'paws-and-promises',
        'ever-after-national-park',
        'a-perfect-match',
        'groovy-ever-after',
        'library-of-us',
        'casa-amor',
        'golden-heritage',
        'double-happiness'
    ];
BEGIN
    IF pg_catalog.to_regclass('quickweds_private.premium_template_styles') IS NOT NULL THEN
        INSERT INTO quickweds_private.premium_template_styles (style)
        SELECT pg_catalog.unnest(styles)
        ON CONFLICT (style) DO NOTHING;
        RETURN;
    END IF;

    EXECUTE pg_catalog.format($trigger$
        CREATE OR REPLACE TRIGGER quickweds_guard_additional_invitation_styles
        AFTER INSERT OR UPDATE OF template, template_style, user_id, planner_only, deleted_at ON public.weddings
        FOR EACH ROW WHEN (
            NEW.deleted_at IS NULL AND NEW.planner_only IS NOT TRUE
            AND NEW.template_style = ANY (%L::text[])
        )
        EXECUTE FUNCTION quickweds_private.guard_signature_style()
    $trigger$, styles);
END;
$migration$;
