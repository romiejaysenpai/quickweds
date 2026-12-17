-- Register additional styles under the existing premium publishing guard.
-- Does not change wedding records, schema or RLS.
INSERT INTO quickweds_private.premium_template_styles (style)
VALUES ('cinematic-moonlit-fable'), ('cinematic-velvet-coronation'),
       ('cinematic-candlelight-passage'), ('cinematic-firefly-vows'),
       ('cinematic-azure-reverie'), ('cinematic-passport-to-always'),
       ('cinematic-the-vow-gazette'), ('cinematic-confetti-post')
ON CONFLICT (style) DO NOTHING;
