import type { CSSProperties } from 'react';
import type { Wedding } from '@/types/wedding';
import { CINEMATIC_INVITATIONS } from './cinematic-invitations';

export const CANVA_LAYOUT_REVISION = '2026-12-18-stationery-4';

/** Asset-based invitation collection; saved through existing template/style fields. */
export const CANVA_WEDDING_DESIGNS = [
    {
        "id": "sofia-sand",
        "name": "Sofia Sand · Passport to Love",
        "templateId": "elopement",
        "accent": "#8c6e56",
        "paper": "#fbf8f3",
        "source": "https://studiocreativethings.my.canva.site/sofia-website-16-01-multipage-sand",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/sofia-sand.webp"
    },
    {
        "id": "azzurra",
        "name": "Azzurra",
        "templateId": "garden",
        "accent": "#536b85",
        "paper": "#f9f8f5",
        "source": "https://studiocreativethings.my.canva.site/azzura-website-17-02",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/azzurra.webp"
    },
    {
        "id": "old-money-black",
        "name": "Old Money Black",
        "templateId": "luxury",
        "accent": "#8c6f3a",
        "paper": "#fbf9f5",
        "source": "https://studiocreativethings.my.canva.site/old-money-black-website-54-02",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/old-money-black.webp"
    },
    {
        "id": "old-money-olive",
        "name": "Old Money Olive",
        "templateId": "luxury",
        "accent": "#4b533b",
        "paper": "#fbf9f5",
        "source": "https://studiocreativethings.my.canva.site/old-money-olive-website-54-02",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/old-money-olive.webp"
    },
    {
        "id": "old-money-burgundy",
        "name": "Old Money Burgundy",
        "templateId": "luxury",
        "accent": "#672533",
        "paper": "#fbf9f5",
        "source": "https://studiocreativethings.my.canva.site/old-money-website-54-02",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/old-money-burgundy.webp"
    },
    {
        "id": "flora-burgundy",
        "name": "Flora Burgundy & Olive",
        "templateId": "botanical-arch",
        "accent": "#692b3b",
        "paper": "#f9f5eb",
        "source": "https://studiocreativethings.my.canva.site/flora-website-06-03-olive-burgundy",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/flora-burgundy.webp"
    },
    {
        "id": "dora",
        "name": "Dora",
        "templateId": "elegance",
        "accent": "#8c806a",
        "paper": "#fbf8f1",
        "source": "https://studiocreativethings.my.canva.site/dora-website-14-01-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/dora.webp"
    },
    {
        "id": "ambra",
        "name": "Ambra",
        "templateId": "editorial-romance",
        "accent": "#a16a42",
        "paper": "#fbf5ed",
        "source": "https://studiocreativethings.my.canva.site/ambra-website-15-01-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/ambra.webp"
    },
    {
        "id": "sofia-card",
        "name": "Sofia Travel Cards",
        "templateId": "elopement",
        "accent": "#8c6e56",
        "paper": "#fbf8f3",
        "source": "https://studiocreativethings.my.canva.site/sofia-website-16-02-card",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/sofia-card.webp"
    },
    {
        "id": "isla",
        "name": "Isla",
        "templateId": "tropical",
        "accent": "#557e69",
        "paper": "#faf6eb",
        "source": "https://studiocreativethings.my.canva.site/isla-website-03-02",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/isla.webp"
    },
    {
        "id": "ella",
        "name": "Ella",
        "templateId": "minimal",
        "accent": "#715d49",
        "paper": "#faf7f1",
        "source": "https://studiocreativethings.my.canva.site/ella-website-50-01-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/ella.webp"
    },
    {
        "id": "sofia-gold",
        "name": "Sofia Gold",
        "templateId": "elopement",
        "accent": "#a88843",
        "paper": "#fcf8ef",
        "source": "https://studiocreativethings.my.canva.site/sofia-website-16-02-gold",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/sofia-gold.webp"
    },
    {
        "id": "flora",
        "name": "Flora",
        "templateId": "botanical-arch",
        "accent": "#768267",
        "paper": "#fcf9f1",
        "source": "https://studiocreativethings.my.canva.site/flora-website-06-02-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/flora.webp"
    },
    {
        "id": "fiorella",
        "name": "Fiorella",
        "templateId": "romantic",
        "accent": "#9b5360",
        "paper": "#fcf7f0",
        "source": "https://studiocreativethings.my.canva.site/fiorella-website-08-02-webiste",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/fiorella.webp"
    },
    {
        "id": "luisa",
        "name": "Luisa",
        "templateId": "vintage",
        "accent": "#656f58",
        "paper": "#fcf7ef",
        "source": "https://studiocreativethings.my.canva.site/luisa-website-23-01",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/luisa.webp"
    },
    {
        "id": "marisol",
        "name": "Marisol",
        "templateId": "riviera",
        "accent": "#c18d41",
        "paper": "#fff9ed",
        "source": "https://studiocreativethings.my.canva.site/marisol-website-21-09",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/marisol.webp"
    },
    {
        "id": "laurel",
        "name": "Laurel",
        "templateId": "garden",
        "accent": "#697058",
        "paper": "#faf6ed",
        "source": "https://studiocreativethings.my.canva.site/laurel-website-36-02-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/laurel.webp"
    },
    {
        "id": "cloe",
        "name": "Cloe",
        "templateId": "editorial",
        "accent": "#6b322c",
        "paper": "#fcf9f0",
        "source": "https://studiocreativethings.my.canva.site/cloe-online-53-02-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/cloe.webp"
    },
    {
        "id": "beach",
        "name": "Beach",
        "templateId": "pearl-coastal",
        "accent": "#557d86",
        "paper": "#fbf7ec",
        "source": "https://studiocreativethings.my.canva.site/beach",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/beach.webp"
    },
    {
        "id": "old-money-black-invitation",
        "name": "Old Money Black · Invitation",
        "templateId": "luxury",
        "accent": "#8c6f3a",
        "paper": "#fbf9f5",
        "source": "https://studiocreativethings.my.canva.site/old-money-black-online-54-02-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/old-money-black-invitation.webp"
    },
    {
        "id": "pearls-and-pears",
        "name": "Pearls & Pears · Orchard Romance",
        "templateId": "garden",
        "accent": "#7c8653",
        "paper": "#faf7ef",
        "source": "https://ninety4studio.com/products/pearls-pears-canva-wedding-website-template-digital-wedding-invitation-kopie",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/pearls-and-pears-reference-20261202.webp"
    },
    {
        "id": "tropical-aloha",
        "name": "Tropical Aloha · Island Suite",
        "templateId": "tropical",
        "accent": "#1f6e73",
        "paper": "#faf6ec",
        "source": "https://ninety4studio.com/products/tropical-hawaii-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/tropical-aloha-reference-20261202.webp"
    },
    {
        "id": "italian-burgundy",
        "name": "Italian Burgundy · Reception",
        "templateId": "editorial-romance",
        "accent": "#6e2230",
        "paper": "#fbf6f0",
        "source": "https://ninety4studio.com/products/italian-canva-wedding-website-template-digital-wedding-invitation-1",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/italian-burgundy-reference-20261202.webp"
    },
    {
        "id": "garden-green-botanical",
        "name": "Garden Green · Botanical",
        "templateId": "botanical-arch",
        "accent": "#4f6b4b",
        "paper": "#f7faf5",
        "source": "https://ninety4studio.com/products/green-canva-wedding-website-template-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/garden-green-botanical-reference-20261202.webp"
    },
    {
        "id": "beige-editorial-neutral",
        "name": "Beige & Burgundy · Editorial",
        "templateId": "editorial",
        "accent": "#7d6854",
        "paper": "#f6f1e8",
        "source": "https://ninety4studio.com/products/beige-canva-wedding-website-template-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/beige-editorial-neutral-reference-20261202.webp"
    },
    {
        "id": "colorful-bloom-summer",
        "name": "Colorful Bloom · Summer Editorial",
        "templateId": "wildflower",
        "accent": "#d45d4c",
        "paper": "#fff9f2",
        "source": "https://ninety4studio.com/products/colorful-canva-wedding-website-template-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/colorful-bloom-summer-reference-20261202.webp"
    },
    {
        "id": "western-desert-romance",
        "name": "Western Desert · Line-Art Suite",
        "templateId": "rustic",
        "accent": "#a85d3c",
        "paper": "#faf4ea",
        "source": "https://ninety4studio.com/products/western-canva-wedding-website-template-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/western-desert-romance-reference-20261202.webp"
    },
    {
        "id": "lavender-sage-floral",
        "name": "Purple & Green · Lavender Floral",
        "templateId": "watercolor-meadow",
        "accent": "#6e557c",
        "paper": "#faf7fb",
        "source": "https://ninety4studio.com/products/romantic-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/lavender-sage-floral-reference-20261202.webp"
    },
    {
        "id": "floral-romance-sketch",
        "name": "Floral Romance · Line-Art",
        "templateId": "romantic",
        "accent": "#b36a76",
        "paper": "#fdf8f6",
        "source": "https://ninety4studio.com/products/floral-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/floral-romance-sketch-reference-20261202.webp"
    },
    {
        "id": "fine-art-garden",
        "name": "Fine-Art Garden · Minimal",
        "templateId": "minimal",
        "accent": "#596654",
        "paper": "#fcfbf7",
        "source": "https://ninety4studio.com/products/elegant-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/fine-art-garden-reference-20261202.webp"
    },
    {
        "id": "old-money-monogram",
        "name": "Old Money · Heritage Monogram",
        "templateId": "luxury",
        "accent": "#3d352e",
        "paper": "#f8f5ef",
        "source": "https://ninety4studio.com/products/old-money-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/old-money-monogram-reference-20261202.webp"
    },
    {
        "id": "petal-sage-preppy",
        "name": "Pink & Green · Preppy Garden",
        "templateId": "petal-note",
        "accent": "#c96b82",
        "paper": "#fdf7f8",
        "source": "https://ninety4studio.com/products/pink-green-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/petal-sage-preppy-reference-20261202.webp"
    },
    {
        "id": "delft-blue-coastal",
        "name": "Blue Coastal · Cornflower Suite",
        "templateId": "coastal-vow",
        "accent": "#3b6796",
        "paper": "#f7fafe",
        "source": "https://ninety4studio.com/products/blue-canva-wedding-website-template-with-rsvp-digital-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/delft-blue-coastal-reference-20261202.webp"
    },
    {
        "id": "italian-flatlay-terracotta",
        "name": "Italian Flat-Lay · Terracotta",
        "templateId": "riviera",
        "accent": "#b86442",
        "paper": "#fcf6ee",
        "source": "https://ninety4studio.com/products/wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/italian-flatlay-terracotta-reference-20261202.webp"
    },
    {
        "id": "disco-floral",
        "name": "Disco Floral · Mirrorball Party",
        "templateId": "wildflower",
        "accent": "#d33987",
        "paper": "#fffdf9",
        "source": "https://ninety4studio1.my.canva.site/disco",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/disco-floral-reference.webp"
    },
    {
        "id": "secret-garden-postcards",
        "name": "Secret Garden · Postcard Journal",
        "templateId": "garden",
        "accent": "#7e8b57",
        "paper": "#fcf8ed",
        "source": "https://demo.laceandfound.com/secret-garden-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/secret-garden-postcards-reference.webp"
    },
    {
        "id": "enchanted-garden-blue",
        "name": "Enchanted Garden · Butterfly Blue",
        "templateId": "romantic",
        "accent": "#91a9be",
        "paper": "#faf8f2",
        "source": "https://demo.laceandfound.com/enchanted-garden-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/enchanted-garden-blue-reference.webp"
    },
    {
        "id": "mocha-mousse",
        "name": "Mocha Mousse · Linen & Wax",
        "templateId": "vintage",
        "accent": "#674b3e",
        "paper": "#f5f0e7",
        "source": "https://demo.laceandfound.com/mocha-mousse-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/mocha-mousse-reference.webp"
    },
    {
        "id": "heirloom-navy",
        "name": "Heirloom Navy · Etched Gold",
        "templateId": "luxury",
        "accent": "#263747",
        "paper": "#f9f6ef",
        "source": "https://demo.laceandfound.com/heirloom-navy-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/heirloom-navy-reference.webp"
    },
    {
        "id": "coastal-shell-lace",
        "name": "Coastal Beach · Shell & Lace",
        "templateId": "pearl-coastal",
        "accent": "#8399ac",
        "paper": "#f8f7f2",
        "source": "https://demo.laceandfound.com/coastal-beach-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/coastal-shell-lace-reference.webp"
    },
    {
        "id": "burgundy-silver-tray",
        "name": "Burgundy · Silver Tray Suite",
        "templateId": "royal",
        "accent": "#621b2c",
        "paper": "#610d22",
        "source": "https://studiohov.my.canva.site/03/",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/burgundy-silver-tray-reference.webp"
    },
    {
        "id": "retro-checkered",
        "name": "Retro Checkered · Burgundy Editorial",
        "templateId": "editorial",
        "accent": "#61262d",
        "paper": "#f7f1e8",
        "source": "https://oct19-wedding-template-1.my.canva.site/retro-checkered-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/retro-checkered-reference.webp"
    },
    {
        "id": "indian-splendor",
        "name": "Indian Splendor · Burgundy & Gold",
        "templateId": "royal",
        "accent": "#892c38",
        "paper": "#fff8ee",
        "source": "https://almaviamuse.my.canva.site/demo-splendor",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/indian-splendor-reference.webp"
    },
    {
        "id": "yellow-floral-envelope",
        "name": "Yellow Floral · Golden Envelope",
        "templateId": "botanical-arch",
        "accent": "#c7a435",
        "paper": "#fffdf5",
        "source": "https://sundayinmay.my.canva.site/yellow-wedding-floral",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/yellow-floral-envelope-reference.webp"
    },
    {
        "id": "vintage-ivory-suite",
        "name": "Vintage Ivory · Lace Stationery",
        "templateId": "heirloom",
        "accent": "#8d806e",
        "paper": "#fbf8f1",
        "source": "https://sevengridmilestones.my.canva.site/vintage-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/vintage-ivory-suite-reference.webp"
    },
    {
        "id": "dutch-still-life",
        "name": "Dutch Still Life · Floral Save the Date",
        "templateId": "vintage",
        "accent": "#6f2839",
        "paper": "#f4efe3",
        "source": "https://democodastudio.my.canva.site/copy-of-wedding-website/",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/dutch-still-life-reference.webp"
    },
    {
        "id": "forever-on-vinyl",
        "samplePhoto": "/templates/canva-pages/previews/couple-reception.webp",
        "collection": "celebration",
        "name": "Forever on Vinyl",
        "templateId": "film",
        "accent": "#372f2a",
        "paper": "#f4f2ee",
        "source": "https://rsvp-now.my.canva.site/vinyl-record-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/forever-on-vinyl.webp"
    },
    {
        "id": "lucky-in-love",
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "collection": "celebration",
        "name": "Lucky in Love",
        "templateId": "vintage",
        "accent": "#af222c",
        "paper": "#ffe8e6",
        "source": "https://rsvp-now.my.canva.site/85",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/lucky-in-love.webp"
    },
    {
        "id": "paws-and-promises",
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "collection": "celebration",
        "name": "Paws & Promises",
        "templateId": "garden",
        "accent": "#49512d",
        "paper": "#f5f4e9",
        "source": "https://p143306.my.canva.site/paw-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/paws-and-promises.webp"
    },
    {
        "id": "ever-after-national-park",
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "collection": "celebration",
        "name": "Ever After National Park",
        "templateId": "elopement",
        "accent": "#435542",
        "paper": "#f8f1e8",
        "source": "https://eclecticspell.my.canva.site/08-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/ever-after-national-park.webp"
    },
    {
        "id": "a-perfect-match",
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "collection": "celebration",
        "name": "A Perfect Match",
        "templateId": "editorial",
        "accent": "#5b3125",
        "paper": "#f7f2ea",
        "source": "https://studioack.my.canva.site/classic",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/a-perfect-match.webp"
    },
    {
        "id": "groovy-ever-after",
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "collection": "celebration",
        "name": "Groovy Ever After",
        "templateId": "editorial",
        "accent": "#533858",
        "paper": "#f7f3f9",
        "source": "https://wedding-retro-photo.my.canva.site/bold-wedding",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/groovy-ever-after.webp"
    },
    {
        "id": "library-of-us",
        "samplePhoto": "/templates/canva-pages/previews/couple-reception.webp",
        "collection": "celebration",
        "name": "The Library of Us",
        "templateId": "luxury",
        "accent": "#551e26",
        "paper": "#f3eee5",
        "source": "https://editexample.my.canva.site/dark-academia-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/library-of-us.webp"
    },
    {
        "id": "casa-amor",
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "collection": "celebration",
        "name": "Casa Amor",
        "templateId": "elopement",
        "accent": "#8b5131",
        "paper": "#fffaf4",
        "source": "https://daintiestdesigns.my.canva.site/beige-example-talavera-terracotta-wedding-website",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/casa-amor.webp"
    },
    {
        "id": "golden-heritage",
        "samplePhoto": "/templates/canva-pages/previews/couple-heritage.webp",
        "collection": "celebration",
        "name": "Golden Heritage",
        "templateId": "traditional",
        "accent": "#81441a",
        "paper": "#fff3d8",
        "source": "https://www.etsy.com/listing/4444551386/ghanaian-traditional-wedding-invitation",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/golden-heritage.webp"
    },
    {
        "id": "double-happiness",
        "samplePhoto": "/templates/canva-pages/previews/couple-reception.webp",
        "collection": "celebration",
        "name": "Double Happiness",
        "templateId": "royal",
        "accent": "#8b141c",
        "paper": "#fff6f1",
        "source": "https://www.etsy.com/uk/listing/4467207004/wedding-website-template-canva-online",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/double-happiness.webp"
    },
    {
        "id": "amalfi-limoni",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "name": "Amalfi Limoni · Capri Tile",
        "templateId": "coastal-vow",
        "accent": "#1e4d8c",
        "paper": "#fcf9f2",
        "source": "https://quickweds.site/templates/canva-style#amalfi-limoni",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/amalfi-limoni.webp"
    },
    {
        "id": "wedding-gazette",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "name": "The Wedding Gazette",
        "templateId": "vogue",
        "accent": "#2c2623",
        "paper": "#f7f3ea",
        "source": "https://quickweds.site/templates/canva-style#wedding-gazette",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/wedding-gazette.webp"
    },
    {
        "id": "villa-toscana",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-heritage.webp",
        "name": "Villa Toscana · Olive Arch",
        "templateId": "rustic",
        "accent": "#a95335",
        "paper": "#faf5ec",
        "source": "https://quickweds.site/templates/canva-style#villa-toscana",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/villa-toscana.webp"
    },
    {
        "id": "polaroid-keepsake",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-reception.webp",
        "name": "Polaroid Keepsake",
        "templateId": "film",
        "accent": "#b56e56",
        "paper": "#faf7f2",
        "source": "https://quickweds.site/templates/canva-style#polaroid-keepsake",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/polaroid-keepsake.webp"
    },
    {
        "id": "parisian-bow",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "name": "Parisian Bow · Silk Ribbon",
        "templateId": "romantic",
        "accent": "#b0717a",
        "paper": "#fcf8f7",
        "source": "https://quickweds.site/templates/canva-style#parisian-bow",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/parisian-bow.webp"
    },
    {
        "id": "boarding-pass",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "name": "Boarding Pass · First Class",
        "templateId": "elopement",
        "accent": "#1e324a",
        "paper": "#f9f6f0",
        "source": "https://quickweds.site/templates/canva-style#boarding-pass",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/boarding-pass.webp"
    },
    {
        "id": "chinoiserie-toile",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-heritage.webp",
        "name": "Chinoiserie Blue · Toile",
        "templateId": "heirloom",
        "accent": "#2e4f7a",
        "paper": "#fdfcfa",
        "source": "https://quickweds.site/templates/canva-style#chinoiserie-toile",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/chinoiserie-toile.webp"
    },
    {
        "id": "kyoto-washi",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "name": "Kyoto Minimal · Washi",
        "templateId": "sakura",
        "accent": "#9c7e47",
        "paper": "#f8f5ee",
        "source": "https://quickweds.site/templates/canva-style#kyoto-washi",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/kyoto-washi.webp"
    },
    {
        "id": "midnight-velvet",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-reception.webp",
        "name": "Midnight Velvet · Starlight",
        "templateId": "celestial",
        "accent": "#d4af6a",
        "paper": "#141826",
        "source": "https://quickweds.site/templates/canva-style#midnight-velvet",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/midnight-velvet.webp"
    },
    {
        "id": "pressed-wildflower",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "name": "Pressed Wildflower · Meadow",
        "templateId": "wildflower",
        "accent": "#6b7b60",
        "paper": "#faf7f0",
        "source": "https://quickweds.site/templates/canva-style#pressed-wildflower",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/pressed-wildflower.webp"
    },
    {
        "id": "heirloom-lace-espresso",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-heritage.webp",
        "name": "Heirloom Lace · Espresso & Ivory",
        "templateId": "heirloom",
        "accent": "#634231",
        "paper": "#faf5ee",
        "source": "https://quickweds.site/templates/canva-style#heirloom-lace-espresso",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/heirloom-lace-espresso.webp"
    },
    {
        "id": "swan-lace-sage",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-meadow.webp",
        "name": "Swan Lace · Sage & Blush",
        "templateId": "romantic",
        "accent": "#6d8068",
        "paper": "#f8faf6",
        "source": "https://quickweds.site/templates/canva-style#swan-lace-sage",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/swan-lace-sage.webp"
    },
    {
        "id": "butter-blue-envelope",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "name": "Butter & Blue · Envelope Suite",
        "templateId": "elegance",
        "accent": "#4a6b94",
        "paper": "#fdf8e6",
        "source": "https://quickweds.site/templates/canva-style#butter-blue-envelope",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/butter-blue-envelope.webp"
    },
    {
        "id": "vintage-photobooth",
        "stationery": true,
        "samplePhoto": "/templates/canva-pages/previews/couple-city.webp",
        "name": "Vintage Photo-Booth · Lace Edition",
        "templateId": "vintage",
        "accent": "#7a5340",
        "paper": "#f9f5ec",
        "source": "https://quickweds.site/templates/canva-style#vintage-photobooth",
        "fontStyle": "Calligraphy",
        "titleFontStyle": "default",
        "preview": "/templates/canva-pages/previews/vintage-photobooth.webp"
    }
] as const;

const WITHOUT_ENVELOPE = new Set([
    'secret-garden-postcards', 'retro-checkered',
    'forever-on-vinyl', 'lucky-in-love', 'ever-after-national-park', 'groovy-ever-after', 'library-of-us', 'casa-amor',
    'sofia-sand', 'beach', 'sofia-gold',
    'pearls-and-pears', 'tropical-aloha', 'italian-burgundy', 'garden-green-botanical',
    'beige-editorial-neutral', 'colorful-bloom-summer', 'western-desert-romance', 'lavender-sage-floral',
]);

export function hasCanvaEnvelope(id: string) {
    return !WITHOUT_ENVELOPE.has(id);
}

export type CanvaWeddingDesign = typeof CANVA_WEDDING_DESIGNS[number];
export function getCanvaWeddingDesign(wedding: Pick<Wedding, 'template' | 'template_style'>) {
    return CANVA_WEDDING_DESIGNS.find(design => design.id === wedding.template_style && design.templateId === wedding.template)
        || CINEMATIC_INVITATIONS.find(design => design.renderer === 'canva' && design.id === wedding.template_style && design.templateId === wedding.template);
}
export function getCanvaWeddingPageStyle(wedding: Wedding): CSSProperties & Record<`--${string}`, string> {
    const design = getCanvaWeddingDesign(wedding);
    if (!design || design.id === 'sofia-sand') return {};
    const backgrounds: Record<string, string> = { white: '#ffffff', cream: '#fff8f4', satin: '#fdf5e6', paper: '#f4f1ea', minimal: '#f9f9f9', rose: '#fff5f5', linen: '#faf9f6' };
    const paper = backgrounds[wedding.background_style || ''] || design.paper;
    const isDarkPaper = ['#141826', '#610d22'].includes(paper.toLowerCase());
    const ink = isDarkPaper ? '#f5f1e8' : '#3b342e';
    const secondary = isDarkPaper ? 'rgba(245, 241, 232, 0.76)' : '#6e655e';
    return {
        '--builder-paper': paper,
        '--builder-ink': ink,
        '--builder-border': 'color-mix(in srgb, currentColor 20%, transparent)',
        '--background': paper,
        '--color-background': paper,
        '--foreground': ink,
        '--color-foreground': ink,
        '--text-secondary': secondary,
        '--wedding-heading': ink,
        '--wedding-ink': ink,
        backgroundColor: paper,
        color: ink,
        colorScheme: isDarkPaper ? 'dark' : 'light',
    };
}
