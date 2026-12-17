-- Register the ten Canva-style invitations with the existing Pro publish guard.
-- Preserves wedding rows, draft access and all existing grants and policies.
INSERT INTO quickweds_private.premium_template_styles (style)
VALUES
    ('forever-on-vinyl'),
    ('lucky-in-love'),
    ('paws-and-promises'),
    ('ever-after-national-park'),
    ('a-perfect-match'),
    ('groovy-ever-after'),
    ('library-of-us'),
    ('casa-amor'),
    ('golden-heritage'),
    ('double-happiness')
ON CONFLICT (style) DO NOTHING;
