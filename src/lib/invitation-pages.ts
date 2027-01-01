import { CANVA_WEDDING_DESIGNS, hasCanvaEnvelope } from './canva-wedding-designs';
import { CINEMATIC_INVITATIONS } from './cinematic-invitations';

type Collection = 'beach' | 'minimalist' | 'luxury' | 'floral' | 'interactive' | 'filipino';

type InvitationStory = {
  designId: string;
  slug: string;
  title: string;
  tags: Collection[];
  description: string;
  alt: string;
  colors: Record<string, string>;
  advice: string;
  wording: string;
  language?: 'tl';
};

// Keep editorial copy separate from the template catalog. Only pass public display
// fields to the gallery, and always use the builder’s actual template/style pair.
function invitation(story: InvitationStory) {
  const design = CANVA_WEDDING_DESIGNS.find(item => item.id === story.designId)
    ?? CINEMATIC_INVITATIONS.find(item => item.id === story.designId && item.format !== 'save-the-date');
  if (!design) throw new Error(`Unknown wedding invitation design: ${story.designId}`);
  const path = `/invitations/${story.slug}`;
  const cinematic = 'slug' in design;
  return {
    ...story,
    path,
    name: design.name,
    templateId: design.templateId,
    format: cinematic ? 'Cinematic' : 'Canva-style',
    image: cinematic ? `/templates/cinematic/previews/${design.slug}.webp` : design.preview,
    preview: cinematic ? `/preview/cinematic/${design.slug}` : `/preview/canva/${design.id}#invitation`,
    envelope: !cinematic && hasCanvaEnvelope(design.id) ? `/preview/canva/${design.id}#envelope` : undefined,
  };
}

export const INVITATION_PAGES = [
  invitation({
    designId: 'boarding-pass',
    slug: 'boarding-pass-wedding-invitation',
    title: 'Boarding Pass Wedding Invitation',
    tags: ['beach', 'filipino'],
    description: 'A first-class ticket for a destination wedding. A horizontal photo separates your names from the departure details in this ivory invitation.',
    alt: 'Cream boarding pass with a coastal portrait between two fine rules',
    colors: { Ink: '#263443', Sand: '#E1D2B6', Ivory: '#F9F6EE' },
    advice: 'Choose a wide photo that leaves room on either side of you. If guests are flying to the Philippines, write the month in full and list the nearest airport separately from the ceremony address. Call the ceremony time “local time” so it cannot be mistaken for a flight.',
    wording: 'Your destination is Panglao! Join Ana and Luis on 20 June at 4 pm for vows by the sea. Let us know by 1 April if you’ll be on board.',
  }),
  invitation({
    designId: 'cinematic-crimson-seal',
    slug: 'animated-envelope-wedding-invitation',
    title: 'Animated Envelope Wedding Invitation',
    tags: ['interactive', 'luxury'],
    description: 'Guests tap the gold wax seal on a deep red envelope to open Crimson Seal. The invitation unfolds as a set of parchment cards.',
    alt: 'Gold monogram seal on the folded flap of a crimson envelope',
    colors: { Oxblood: '#5A0D18', Gilt: '#C8A87A', Parchment: '#F4ECDE' },
    advice: 'Use a short line of greeting to leave room for the seal and the names. Before sending, ask a friend to open the first card and find the reply form on a phone. Include the RSVP deadline in your message as well.',
    wording: 'A little letter for you. Open the seal to join Mila and Gabriel for an evening of vows, candlelight and dancing on 18 October. Please reply by 20 September.',
  }),
  invitation({
    designId: 'pressed-wildflower',
    slug: 'pressed-wildflower-wedding-invitation',
    title: 'Pressed Wildflower Wedding Invitation',
    tags: ['floral', 'filipino'],
    description: 'A soft botanical border surrounds a warm paper invitation and an arched portrait. Try this design for a garden lunch or meadow ceremony.',
    alt: 'Pressed flowers framing a deckled card with a portrait in an arch',
    colors: { Heather: '#96657A', Wheat: '#C8AC78', Linen: '#F5EAD9' },
    advice: 'A photo taken in open shade will keep your faces visible inside the arch. If guests will cross a lawn, include a quick note on shoes and give the name of the covered venue in case of rain.',
    wording: 'Meet us under the trees on 8 March for a garden ceremony at 11 am, followed by a long lunch. Flats are welcome on the lawn. Please reply by 10 February.',
  }),
  invitation({
    designId: 'cinematic-blue-hour',
    slug: 'blue-hour-photo-wedding-invitation',
    title: 'Blue Hour Photo Wedding Invitation',
    tags: ['minimalist', 'beach'],
    description: 'A full-height photograph fades into midnight blue behind ivory lettering. Blue Hour suits an evening ceremony or a quiet waterfront dinner.',
    alt: 'A dusk portrait fading into a deep navy panel with white names',
    colors: { Midnight: '#152742', Slate: '#526988', Mist: '#DFE6EE' },
    advice: 'Choose a portrait with your faces together in the upper half. The lower edge carries the names, so leave some water or sky there. For sunset vows, give an arrival time as well as a ceremony time.',
    wording: 'Please arrive at the pier by 5 pm on 12 May. We’ll say our vows just before sunset and stay by the water for dinner. Kindly RSVP by 12 April.',
  }),
  invitation({
    designId: 'old-money-burgundy',
    slug: 'old-money-burgundy',
    title: 'Old Money Burgundy Wedding Invitation',
    tags: ['luxury', 'interactive'],
    description: 'A scalloped ivory label and a softly tinted estate photograph introduce this formal wedding invitation with burgundy accents.',
    alt: 'Script names on a scalloped ivory label over a tree-lined estate drive',
    colors: { Burgundy: '#672533', Taupe: '#AC9582', Porcelain: '#FBF9F5' },
    advice: 'The centered label works well for a short venue name. Place the complete street address and gate instructions in the details. Carry the burgundy accent through to menus with a narrow ribbon or a single printed line.',
    wording: 'Together with their families, Isabel and Andrés request the pleasure of your company at their wedding on 14 November at four in the afternoon. Dinner will follow in the hall.',
  }),
  invitation({
    designId: 'swan-lace-sage',
    slug: 'sage-green-wedding-invitation',
    title: 'Sage Green and Blush Wedding Invitation',
    tags: ['floral', 'filipino'],
    description: 'Swan Lace pairs sage ribbon with blush lace and a small arched photograph. The muted colors suit a morning ceremony and family luncheon.',
    alt: 'Ivory invitation with blush lace, a sage bow and an arched photo',
    colors: { Sage: '#98A183', Blush: '#DDBAB2', Pearl: '#F3E8DC' },
    advice: 'Use a photo with both faces close to the center so the arch keeps them in frame. If sage is reserved for bridesmaids, say so in the attire note and suggest two other colors guests can wear.',
    wording: 'Samahan ninyo po kami sa aming kasal sa ika-9 ng Mayo, alas-diyes ng umaga. Kasunod nito ang tanghalian sa hardin. Pakikumpirma po ang pagdalo bago ang ika-12 ng Abril.',
    language: 'tl',
  }),
  invitation({
    designId: 'cinematic-paper-studio',
    slug: 'modern-minimalist-wedding-invitation',
    title: 'Modern Minimalist Wedding Invitation',
    tags: ['minimalist'],
    description: 'Bold lettering, a red ampersand and a single curved photograph give Paper Studio the look of a modern art print on cream paper.',
    alt: 'Bold names above a round-topped garden portrait and a red date',
    colors: { Vermilion: '#AF3219', Espresso: '#302821', Cream: '#FFF5E7' },
    advice: 'Pick a photo with a clear center and a simple background. Try your first names at phone width, especially if one is much longer than the other. A single line about the celebration keeps the invitation as direct as the type.',
    wording: 'Jo and Ari are getting married. Join us at the gallery on 7 September at 3 pm. Stay for supper and a toast. RSVP by 10 August.',
  }),
  invitation({
    designId: 'coastal-shell-lace',
    slug: 'seashell-beach-wedding-invitation',
    title: 'Seashell Beach Wedding Invitation',
    tags: ['beach', 'interactive'],
    description: 'A shell, lace and slate-blue ribbon tie together a seaside stationery set. Preview the layered cards for a resort or barefoot beach ceremony.',
    alt: 'Shell, ribbon and pale blue paper cards beneath an open envelope',
    colors: { Surf: '#B7CFDB', Slate: '#586D81', Shell: '#F6EFE6' },
    advice: 'Name the resort entrance and the exact meeting point on the beach. If the ceremony is on sand but dinner is on a terrace, explain the walk between them so guests can plan footwear and mobility assistance.',
    wording: 'Find us by the white parasols on the south beach at 4 pm on 24 February. We’ll walk up to the terrace for dinner after the ceremony. Please reply by 10 January.',
  }),
  invitation({
    designId: 'flora-burgundy',
    slug: 'burgundy-and-olive-wedding-invitation',
    title: 'Burgundy and Olive Floral Wedding Invitation',
    tags: ['floral', 'luxury'],
    description: 'Flora layers white blooms, a burgundy date card and an olive envelope. A good fit for a vineyard reception or an evening in a garden.',
    alt: 'Olive envelope, cream floral stationery and a deep red date card',
    colors: { Merlot: '#692B3B', Olive: '#49553C', Ivory: '#F9F5EB' },
    advice: 'Use a mix of close portraits and one wider landscape for the small photo spaces. If dinner starts after dark, tell guests when the garden opens and which part of the evening will be outdoors.',
    wording: 'Camille and Rafael invite you to a garden wedding on 11 July. The gates open at 4 pm for a 4:30 pm ceremony. Dinner follows under the lights. Kindly reply by 15 June.',
  }),
  invitation({
    designId: 'cinematic-wisteria',
    slug: 'wisteria-garden-wedding-invitation',
    title: 'Wisteria Garden Wedding Invitation',
    tags: ['interactive', 'floral'],
    description: 'Ivory doors open onto a glasshouse framed by lilac wisteria. Preview the butterfly animation for a conservatory or garden wedding.',
    alt: 'Lilac blossoms hanging over the arched doors of a glasshouse',
    colors: { Lilac: '#A894C1', Leaf: '#819274', Chalk: '#FAF7F3' },
    advice: 'Use the name of the garden room as well as the venue. For a ceremony inside a large park, include the nearest gate and the walking time to the glasshouse. Give a contact for guests who need help finding the entrance.',
    wording: 'Follow the garden path to the glasshouse on 3 April for the wedding of Lily and Sam. Please meet us at the east gate at 2 pm. We’d love your reply by 1 March.',
  }),
  invitation({
    designId: 'dora',
    slug: 'filipiniana-wedding-invitation',
    title: 'Filipiniana Wedding Invitation with Dora',
    tags: ['filipino', 'minimalist'],
    description: 'Pair Dora’s ivory flowers and dark ribbon with a Filipiniana dress code. See Tagalog wording for a family ceremony and reception.',
    alt: 'Ivory floral stationery on a dark envelope with a gold seal',
    colors: { Piña: '#E9D7B9', Cacao: '#554436', White: '#FBF8F1' },
    advice: 'If your families are hosting together, include both family names in your welcome. Describe Filipiniana or Barong Tagalog attire in a separate note. Confirm the spelling and preferred titles of your ninongs and ninangs before sharing the link.',
    wording: 'Kasama ang aming mga pamilya, malugod po namin kayong inaanyayahan sa aming pag-iisang dibdib sa ika-18 ng Enero, alas-tres ng hapon. Susundan po ito ng salu-salo sa bulwagan.',
    language: 'tl',
  }),
  invitation({
    designId: 'isla',
    slug: 'tropical-island-wedding-invitation',
    title: 'Tropical Island Wedding Invitation',
    tags: ['beach', 'filipino'],
    description: 'Isla brings palm trees, deep green paper and a strip of travel photographs to a digital invitation for a tropical wedding weekend.',
    alt: 'Palm-lined shore behind a white card in a green envelope',
    colors: { Palm: '#175449', Seafoam: '#BBDACB', Coconut: '#FAF6EB' },
    advice: 'Send the island name and travel dates early, then share transfer details when confirmed. Separate the optional welcome gathering from the main ceremony so guests know which evening their RSVP covers.',
    wording: 'Join us in Siargao on 16 March for our wedding by the palms at 4 pm. If you’re already on the island on Friday, come say hello at the beach café. Please confirm Saturday by 15 January.',
  }),
  invitation({
    designId: 'cinematic-emerald-lace',
    slug: 'emerald-green-luxury-wedding-invitation',
    title: 'Emerald Green Luxury Wedding Invitation',
    tags: ['luxury', 'interactive'],
    description: 'A candlelit chandelier and emerald curtains set the scene for Emerald Lace. Explore gold details and scalloped paper for a ballroom wedding.',
    alt: 'A lit chandelier over ivory names and emerald velvet curtains',
    colors: { Emerald: '#234C39', Gold: '#DFB969', Ecru: '#F6F1E3' },
    advice: 'Include a short dress code with examples that match your reception. A hotel may have several ballrooms, so give the room name, floor and correct drop-off point alongside the address.',
    wording: 'Please join Bea and Marcus for a formal evening celebration on 21 December. Cocktails begin at six in the second-floor foyer, followed by dinner in the Grand Ballroom.',
  }),
  invitation({
    designId: 'kyoto-washi',
    slug: 'minimalist-washi-wedding-invitation',
    title: 'Minimalist Washi Wedding Invitation',
    tags: ['minimalist', 'floral'],
    description: 'Kyoto Minimal places a wide photograph on textured paper with tiny pink blossoms and a red cord. Try it for a small spring ceremony.',
    alt: 'Pale layered paper with cherry blossoms, a red cord and a wide portrait',
    colors: { Petal: '#DAA49B', Vermilion: '#A94338', Rice: '#F6EFE4' },
    advice: 'A landscape photo of the two of you walking will fit the wide picture window. Keep the greeting short. For an intimate ceremony, name each invited guest when you send the link so the party size is clear.',
    wording: 'Dear Kai and Aya, we’ve saved two seats for you at our wedding lunch on 5 April. Please meet us in the courtyard at noon and let us know by 1 March if you can come.',
  }),
  invitation({
    designId: 'cinematic-amalfi',
    slug: 'amalfi-coast-wedding-invitation',
    title: 'Amalfi Coast Wedding Invitation',
    tags: ['beach', 'interactive'],
    description: 'A linen bow reveals a painted coast, olive leaves and a deckled card. Amalfi suits a Mediterranean wedding or a seaside terrace reception.',
    alt: 'Hand-painted blue coast with olive branches and a cream paper insert',
    colors: { Olive: '#5A6234', Sky: '#A8C7E0', Lemon: '#DCC875' },
    advice: 'On a hillside, the nearest road and the ceremony terrace may be several flights of stairs apart. Add the shuttle stop or lift entrance and include a return time for guests staying away from the venue.',
    wording: 'Sofia and Marco invite you to the terrace on 19 June at 5 pm. Our shuttle leaves the square at 4:15 pm. Please tell us by 30 April if you’ll need a seat.',
  }),
  invitation({
    designId: 'wedding-gazette',
    slug: 'newspaper-wedding-invitation',
    title: 'Newspaper Wedding Invitation',
    tags: ['filipino', 'minimalist'],
    description: 'The Wedding Gazette gives your news a vintage masthead, ornamental corners and a black-and-white photograph. See a sample wedding headline.',
    alt: 'Wedding Gazette masthead above a large monochrome portrait',
    colors: { Ink: '#201D1A', Newsprint: '#F1E8D7', Sepia: '#957967' },
    advice: 'Lead with the announcement, then give the time and place before the backstory. If you’re inviting relatives overseas, include the city and country. Choose a picture with clear contrast so it also works in black and white.',
    wording: 'Extra! Lea and Paolo are tying the knot. Join the celebration on 28 June at 3 pm in Cebu City, Philippines. Please send your good news by 1 May.',
  }),
  invitation({
    designId: 'ambra',
    slug: 'colorful-floral-wedding-invitation',
    title: 'Colorful Floral Wedding Invitation',
    tags: ['floral', 'interactive'],
    description: 'Ambra gathers loose blossoms, a burgundy card and small photographs into a bright invitation for a colorful spring or summer wedding.',
    alt: 'Red and yellow flowers scattered over an open envelope and photo cards',
    colors: { Poppy: '#B64245', Marigold: '#E2A638', Berry: '#72293C' },
    advice: 'Choose two flower colors for the guest attire examples and leave the rest as decoration. A photo taken against a plain wall keeps the smaller pictures easy to see among the petals.',
    wording: 'Wear a color you love and join Rosa and Eli for an afternoon wedding on 17 August. The ceremony begins at 3 pm in the courtyard. Please RSVP by 20 July.',
  }),
  invitation({
    designId: 'cinematic-noir-edition',
    slug: 'black-and-white-editorial-wedding-invitation',
    title: 'Black and White Editorial Wedding Invitation',
    tags: ['minimalist', 'luxury'],
    description: 'Noir Edition arranges monochrome photographs around bold names on an open white page. Preview this editorial look for a city wedding.',
    alt: 'Black type and scattered monochrome portraits on a white background',
    colors: { Black: '#111111', Silver: '#A2A2A2', White: '#FFFFFF' },
    advice: 'Pair a candid street shot with a close portrait for a mix of scale. If your photo style is monochrome but guests can wear color, make that clear in the attire note. Add a landmark near the entrance for taxi drop-offs.',
    wording: 'Alex and Jude, 10 October. Ceremony at City Hall at 2 pm. Join us for the rooftop reception from 5 pm. Come in cocktail attire, in any color you like.',
  }),
  invitation({
    designId: 'butter-blue-envelope',
    slug: 'butter-yellow-and-blue-wedding-invitation',
    title: 'Butter Yellow and Blue Wedding Invitation',
    tags: ['floral', 'beach'],
    description: 'Pale yellow paper and a blue ribbon frame a cream invitation with an arched portrait. This sunny palette fits a coastal brunch wedding.',
    alt: 'Cream card on yellow paper with a powder-blue ribbon and tiny flowers',
    colors: { Butter: '#F1D77A', Cornflower: '#7396BB', Cream: '#FDF8E6' },
    advice: 'A monochrome picture lets the blue and yellow border stand out. For a morning celebration, specify whether guests should arrive for breakfast or whether the meal will follow the ceremony.',
    wording: 'Meet us for a little morning sunshine on 2 May. Our vows begin at 10 am by the bay, with brunch to follow on the veranda. Please let us know by 5 April if you can join us.',
  }),
  invitation({
    designId: 'double-happiness',
    slug: 'double-happiness-wedding-invitation',
    title: 'Double Happiness Wedding Invitation',
    tags: ['filipino', 'luxury', 'interactive'],
    description: 'A red envelope, gold double happiness motifs and pink blossoms introduce a wedding invitation suited to a Chinese Filipino celebration.',
    alt: 'Red envelope with a wax seal, gold lettering and pink flowers',
    colors: { Red: '#B50F24', Gold: '#D3A04A', Peony: '#E8A3AE' },
    advice: 'If the tea ceremony is for immediate family, send those timings privately to the people involved. Put the shared ceremony and banquet times on the invitation. Confirm how each family wants names written before publishing.',
    wording: 'The Tan and Lim families warmly invite you to celebrate the wedding of Clara and James on 6 September. Please join us for the ceremony at 3 pm and the wedding banquet at 6 pm.',
  }),
];

export type InvitationPage = typeof INVITATION_PAGES[number];

function collection(slug: Collection, label: string, title: string, description: string, advice: string) {
  // Feature designs curated for this theme before those with a secondary match.
  const pages = INVITATION_PAGES.filter(page => page.tags.includes(slug))
    .sort((a, b) => a.tags.indexOf(slug) - b.tags.indexOf(slug));
  return { slug, label, path: `/invitations/collections/${slug}`, title, description, advice, image: pages[0].image, pages };
}

export const INVITATION_COLLECTIONS = [
  collection('beach', 'Beach', 'Beach Wedding Invitations',
    'Explore destination invitations for an island weekend, seaside terrace or barefoot vows. Compare travel cards, watercolor coastlines and tropical palms.',
    'Give guests the nearest airport or pier, the last transfer time and a clear meeting point. For vows on the sand, include the rain plan and a note about shoes.'),
  collection('minimalist', 'Minimalist', 'Minimalist Wedding Invitations',
    'Compare invitations that leave room for a single image, a striking date or a short announcement. Choose from quiet paper textures and modern typography.',
    'Try reading your invitation at arm’s length on a phone. If the date or venue gets lost, move the dress code and directions to a separate details section.'),
  collection('luxury', 'Luxury', 'Luxury Wedding Invitations',
    'Explore formal digital invitations with wax seals, velvet drapes, rich colors and fine stationery for a ballroom, hotel or estate wedding.',
    'Write the venue and room names exactly as guests will see them at the entrance. If you specify formal attire, give two examples that work for the season and location.'),
  collection('floral', 'Floral', 'Floral Wedding Invitations',
    'Compare pressed wildflowers, lilac arches and bright petals for a garden wedding. Each design has a suggested color palette and sample invitation wording.',
    'Borrow one color from the flowers for menus or place cards. If the invitation has a busy border, choose a portrait with an uncluttered background.'),
  collection('interactive', 'Interactive', 'Interactive and Animated Wedding Invitations',
    'Open a digital envelope, lift a seal or step through a garden gate. Try mobile invitation previews and see how guests reach your wedding details.',
    'Preview the opening on your phone, then check how many taps it takes to reach the date, address and RSVP. Include the date and reply deadline in your message for anyone reading on a slow connection.'),
  collection('filipino', 'Filipino weddings', 'Wedding Invitations for Filipino Couples',
    'Explore wedding invitations with English and Tagalog examples, from a family luncheon to a formal Filipiniana celebration or island wedding.',
    'For a church ceremony followed by a separate reception, share both addresses and the time guests should reach each one. Send entourage call times directly to sponsors and attendants.'),
];
