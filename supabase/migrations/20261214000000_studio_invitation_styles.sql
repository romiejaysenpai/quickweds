INSERT INTO quickweds_private.premium_template_styles (style)
VALUES ('cinematic-blue-hour'), ('cinematic-paper-studio'), ('cinematic-cinema-club')
ON CONFLICT (style) DO NOTHING;
