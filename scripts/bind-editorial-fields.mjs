/**
 * Replaces every reference demo wedding detail, split-word/split-letter Framer block,
 * split monogram, reference couple photo, reference video, leaked href, and reference
 * alt/aria-label across all 9 captured editorial JSON scenes with dynamic {{...}}
 * QuickWeds wedding bindings so couples always see 100% their own inputted builder details.
 */
import fs from 'node:fs';
import path from 'node:path';

const SLUGS = [
  'como-noir',
  'siena-script',
  'cedar-verse',
  'crimson-seal',
  'sorrento-sun',
  'cotswold-manor',
  'travertine',
  'garnet-suite',
  'noir-edition',
];

const COUPLES = {
  'como-noir': ['Clara', 'Matteo'],
  'siena-script': ['Elena', 'Julian'],
  'cedar-verse': ['Emily', 'James'],
  'crimson-seal': ['Victoria', 'Robert'],
  'sorrento-sun': ['Clara', 'Theo'],
  'cotswold-manor': ['Emma', 'James'],
  'travertine': ['Charlotte', 'Oliver'],
  'garnet-suite': ['Mariam', 'Rayan'],
  'noir-edition': ['Jamie', 'Veronica'],
};

// Authentic 7% subtle navy-tinted fractalNoise paper grain SVG from Sorrento Sun reference
const SORRENTO_GRAIN_SVG =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .09 0 0 0 0 .13 0 0 0 0 .25 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

const SPLIT_BLOCK_RULES = {
  'como-noir': [],
  'siena-script': [
    [/22:40\s*to\s*Zürich/i, '{{quote}}'],
    [/Saturday,\s*from\s*half\s*past\s*two/i, '{{weekday}}, from {{time}}'],
    [/Getting\s*to\s*the\s*lake/i, 'Getting to {{destination}}'],
  ],
  'cedar-verse': [
    [/June\s*14\s*&\s*15,\s*2027/i, '{{date}}'],
    [/worth\s*knowing\s*before\s*June/i, 'A few things worth knowing before {{month}}.'],
    [/Two\s*days\s*in\s*JUNE/i, 'Celebrating in {{month}} with everyone we love.'],
    [/Everyone\s*in\s*this\s*story\s*is\s*invited/i, '{{welcome}}'],
    [/bookshop\s*in\s*Cambridge/i, '{{quote}}'],
  ],
  'sorrento-sun': [
    [/under\s*the\s*lemon\s*trees/i, '{{welcome}}'],
  ],
  'travertine': [
    [/heart\s*of\s*Rome/i, 'A celebration in {{destination}}'],
  ],
  'noir-edition': [
    [/^27\.02\.27$/, '{{dateNumeric}}'],
  ],
};

const RULES = {
  'como-noir': [
    [/We met on a rainy afternoon at a little café near the station\.[\s\S]*?what it is\./gi, '{{story}}'],
    [/Some stories begin with a grand gesture\. Ours began with a missed train, a shared coffee, and a conversation neither of us wanted to end\./gi, '{{quote}}'],
    [/A day for love, a lifetime of memories\. Saturday, September 18, 2027 at Villa Bellariva · Lake Como, Italy\./gi, '{{weekday}}, {{date}} at {{venue}} · {{address}}'],
    [/We are bringing our favourite people together beside the lake[\s\S]*?under the stars\./gi, '{{welcome}}'],
    [/Please join us as we exchange vows in the garden overlooking the water\.[\s\S]*?begins\./gi, '{{venueNote}}'],
    [/As the sun sets, we will gather for seasonal Italian food[\s\S]*?music does\./gi, '{{receptionNote}}'],
    [/(?:Lake Como|\{\{destination\}\}) has beautiful lakeside hotels[\s\S]*?time to visit\./gi, '{{stay}}'],
    [/Having you with us would mean the world\. Please let us know if you can celebrate this day with us by (?:May 1, 2027|\{\{deadline\}\})\./gi, '{{deadline}}'],
    [/Ceremony in the garden/gi, 'Ceremony at {{venue}}'],
    [/18 · 09 · 2027 — Lake Como/gi, '{{dateNumeric}} — {{destination}}'],
    [/September 18, 2027 · Ceremony at 3:00 PM/gi, '{{date}} · Ceremony at {{time}}'],
    [/Saturday, September 18, 2027/gi, '{{weekday}}, {{date}}'],
    [/18\.09\.27/g, '{{dateNumeric}}'],
    [/3:00 PM · Please arrive by 2:30 PM/gi, '{{time}}'],
    [/6:00 PM until late/gi, '{{receptionTime}}'],
    [/3:00 PM/gi, '{{time}}'],
    [/Via del Lago 18, 22021 Bellagio, Italy/gi, '{{address}}'],
    [/Villa Bellariva · Bellagio, Italy/gi, '{{venue}} · {{address}}'],
    [/The Lakeside Terrace, Villa Bellariva/gi, '{{receptionVenue}}'],
    [/Villa Bellariva Garden/gi, '{{venue}}'],
    [/Villa Bellariva, Lake Como/gi, '{{venue}}, {{destination}}'],
    [/Villa Bellariva/gi, '{{venue}}'],
    [/Lake Como/gi, '{{destination}}'],
    [/Bellagio, Italy/gi, '{{address}}'],
    [/Garden Formal/gi, '{{dressCode}}'],
    [/Think elegant summer evening: suits, flowing dresses, soft colours, and comfortable shoes for the garden paths\. The lake breeze can be cool after sunset, so a light wrap is always a good idea\./gi, '{{attireNotes}}'],
    [/Milan, autumn 2021/gi, '{{destination}}'],
    [/\{\{destination\}\}, 2025/gi, '{{destination}}'],
    [/Very enthusiastic dog named Lumi/gi, 'Celebration with everyone we love'],
    [/Dinner recipes we have attempted/gi, 'Shared memories along the way'],
    [/Cities we have called home/gi, 'Chapters leading to this day'],
    [/Years of choosing each other/gi, 'Memories we cannot wait to share'],
    [/^06$/g, '{{day}}'],
    [/^04$/g, '{{monthShort}}'],
    [/^127$/g, '{{year}}'],
    [/2:30 PM/gi, '{{timeline.0.time}}'],
    [/Guest Arrival/gi, '{{timeline.0.title}}'],
    [/A warm welcome, a little refreshment, and time to find your seat\./gi, '{{timeline.0.detail}}'],
    [/Our favourite promise, in front of our favourite people\./gi, '{{timeline.1.detail}}'],
    [/^4:00 PM$/i, '{{timeline.1.time}}'],
    [/A Toast by the Lake/gi, '{{timeline.1.title}}'],
    [/Raise a glass, share a hug, and enjoy the first golden-hour photographs\./gi, '{{timeline.1.detail}}'],
    [/^5:00 PM$/i, '{{timeline.2.time}}'],
    [/Aperitivo & Garden Stroll/gi, '{{timeline.2.title}}'],
    [/Italian bites, sparkling drinks, and unhurried conversations\./gi, '{{timeline.2.detail}}'],
    [/^6:00 PM$/i, '{{timeline.3.time}}'],
    [/Dinner Under the Lights/gi, '{{timeline.3.title}}'],
    [/Seasonal dishes, long tables, and a few words from the people closest to us\./gi, '{{timeline.3.detail}}'],
    [/^8:30 PM$/i, '{{timeline.4.time}}'],
    [/^The First Dance$/i, '{{timeline.4.title}}'],
    [/One song for us, then the dance floor is yours\./gi, '{{timeline.4.detail}}'],
    [/^11:30 PM$/i, '{{timeline.5.time}}'],
    [/^One Last Song$/i, '{{timeline.5.title}}'],
    [/A final toast and a beautiful end to a day we will never forget\./gi, '{{timeline.5.detail}}'],
    [/^The first hello$/i, '{{caption.0}}'],
    [/^Sunday in the sun$/i, '{{caption.1}}'],
    [/^Our favourite view$/i, '{{caption.2}}'],
    [/^Almost forever$/i, '{{caption.3}}'],
    [/^A quiet kind of magic$/i, '{{caption.4}}'],
    [/^The question$/i, '{{caption.5}}'],
    [/^Just us$/i, '{{caption.6}}'],
    [/^The beginning$/i, '{{caption.7}}'],
    [/A little journey to the lake\./gi, 'Getting to {{destination}}.'],
    [/Ferries and local taxis connect many towns around the lake\. Please check the latest timetables before travelling\./gi, '{{transport}}'],
    [/See you by the lake\./gi, 'See you at {{venue}}.'],
    [/18 · 09 · 2027/g, '{{dateNumeric}}'],
    [/September 18, 2027/gi, '{{date}}'],
    [/May 1, 2027/gi, '{{deadline}}'],
    [/hello@vowcine\.com/gi, '{{contact}}'],
    [/© 2027 Vowciné · Made with love/gi, '© {{year}} {{bride}} & {{groom}}'],
    [/Vowciné/gi, '{{bride}} & {{groom}}'],
    [/The nearest major airports are Milan Malpensa and Milan Linate\.[\s\S]*$/gi, '{{transport}}'],
    [/Milan Malpensa \(MXP\) · about 1 hr 45 min to Bellagio/gi, '{{transport}}'],
    [/Milan Linate \(LIN\) · about 1 hr 20 min to Bellagio/gi, '{{venue}} · {{address}}'],
    [/Milano Centrale to Como by train · about 40 min/gi, '{{destination}}'],
    [/Arriving in Milan/gi, 'Getting to {{destination}}'],
    [/Hotel Aurora · Bellagio/gi, '{{stay}}'],
    [/Casa del Lago Guesthouse · Varenna/gi, '{{venue}}'],
    [/Villa Verde Suites · Como/gi, '{{address}}'],
    [/Milan, 2021|Liguria, 2022|Bellagio, 2023|Turin, 2024|Lyon, 2025|Varenna, 2026|Dolomites, 2026/gi, '{{destination}}'],
    [/^282$/g, '{{count.days}}'],
    [/#ClaraAndMatteo/gi, '{{hashtag}}'],
  ],
  'siena-script': [
    [/We met on the 22:40 from Milan to Zürich[\s\S]*?crossed paths\./gi, '{{story}}'],
    [/Six years, three apartments and one extremely opinionated cat later[\s\S]*?to be there\./gi, '{{quote}}'],
    [/Platform four, Milano Centrale\. Where the train left us, and where he asked\./gi, '{{quote}}'],
    [/years since the 22:40 to Zürich/gi, 'chapters that led us here'],
    [/apartments, and only one with a view of the lake/gi, 'places we have called home'],
    [/extremely opinionated cat called Olive/gi, 'unforgettable celebration ahead'],
    [/question, asked on platform four/gi, 'promise we are ready to make'],
    [/^06$/g, '{{day}}'],
    [/^03$/g, '{{monthShort}}'],
    [/Three o’clock at Chiesa di San Giacomo in Bellagio\. Please arrive by half past two, the bells are famously punctual\./gi, '{{time}} at {{venue}}.'],
    [/\{\{time\}\} at \{\{venue\}\}, \{\{address\}\}\./gi, '{{time}} at {{venue}}.'],
    [/From six at Villa Serrano\. Dinner in the garden under the lanterns, then dancing on the terrace until the last boat\./gi, '{{receptionTime}} at {{receptionVenue}}.'],
    [/\{\{receptionTime\}\} at \{\{receptionVenue\}\}, \{\{receptionAddress\}\}\./gi, '{{receptionTime}} at {{receptionVenue}}.'],
    [/Black tie, softened\. Evening silk, linen suits, sandals you can dance in\. The terrace is stone, so leave the thinnest heels at home\./gi, '{{dressCode}}'],
    [/\{\{dressCode\}\} — \{\{attireNotes\}\}/gi, '{{dressCode}}'],
    [/Evenings by the lake are cool, bring a wrap/gi, '{{attireNotes}}'],
    [/Champagne and shade on the church steps\./gi, '{{timeline.0.detail}}'],
    [/Short, sincere, and followed by a great deal of confetti\./gi, '{{timeline.1.detail}}'],
    [/Boat to the villa/gi, '{{timeline.2.title}}'],
    [/A twenty-minute ride across the lake\. Bring sunglasses\./gi, '{{timeline.2.detail}}'],
    [/Dinner in the garden/gi, '{{timeline.3.title}}'],
    [/Long tables, family style, seconds encouraged\./gi, '{{timeline.3.detail}}'],
    [/Ours first, then everyone, until the band gives up\./gi, '{{timeline.4.detail}}'],
    [/Last boat home/gi, '{{timeline.5.title}}'],
    [/Late-night pizza on the dock and a slow ride back\./gi, '{{timeline.5.detail}}'],
    [/^Guests arrive$/i, '{{timeline.0.title}}'],
    [/^First dance$/i, '{{timeline.4.title}}'],
    [/SAVE THE DATE ✦ 12 · 06 · 2027 ✦/gi, 'SAVE THE DATE ✦ {{dateNumeric}} ✦'],
    [/Saturday, June 12, 2027/gi, '{{weekday}}, {{date}}'],
    [/June 12, 2027, at 3 pm/gi, '{{date}}, at {{time}}'],
    [/June 12, 2027/gi, '{{date}}'],
    [/^June$/i, '{{month}}'],
    [/on the lake/gi, 'at {{venue}}'],
    [/RSVP by May 1st/gi, '{{deadline}}'],
    [/Reply by May 1st/gi, '{{deadline}}'],
    [/Piazza della Chiesa, 22021 Bellagio/gi, '{{address}}'],
    [/Via Regina 14, 22012 Cernobbio/gi, '{{receptionAddress}}'],
    [/Villa Serrano, Lake Como/gi, '{{venue}}, {{destination}}'],
    [/Villa Serrano/gi, '{{receptionVenue}}'],
    [/Chiesa di San Giacomo in Bellagio/gi, '{{venue}}'],
    [/Lake Como/gi, '{{destination}}'],
    [/Como, spring 2026/gi, '{{destination}}'],
    [/hello@elenaandjulian\.[a-z]+/gi, '{{contact}}'],
    [/Fly into Milan/gi, 'Getting to {{destination}}'],
    [/Malpensa or Linate,[\s\S]*$/gi, '{{transport}}'],
    [/We have held rooms at Hotel Lario and Casa Bellavista[\s\S]*$/gi, '{{stay}}'],
    [/Kindly reply by the first of May, 2027\.[\s\S]*$/gi, '{{deadline}}'],
    [/© 2027 · Made with love/gi, '© {{year}} {{bride}} & {{groom}}'],
    [/^184$/g, '{{count.days}}'],
    [/^2:30$/g, '{{timeline.0.time}}'],
    [/^3:00$/g, '{{timeline.1.time}}'],
    [/^4:30$/g, '{{timeline.2.time}}'],
    [/^6:00$/g, '{{timeline.3.time}}'],
    [/^9:00$/g, '{{timeline.4.time}}'],
    [/^12:00$/g, '{{timeline.5.time}}'],
    [/#ElenaAndJulian/gi, '{{hashtag}}'],
  ],
  'cedar-verse': [
    [/Emily & James/gi, '{{bride}} & {{groom}}'],
    [/\bEmily\b/g, '{{bride}}'],
    [/\bJames\b/g, '{{groom}}'],
    [/Designed by Flo/gi, '{{venue}}'],
    [/Neither of us was looking for anything that afternoon\.[\s\S]*?say so out loud\./gi, '{{story}}'],
    [/A formal invitation will follow closer to the time\.[\s\S]*?vines turn\./gi, '{{welcome}}'],
    [/At four in the afternoon, beneath a hundred-year-old oak[\s\S]*?softest heart\./gi, 'At {{time}} at {{venue}}, {{address}}. {{venueNote}}'],
    [/One long table under the string lights[\s\S]*?candles give out\./gi, '{{receptionNote}}'],
    [/Coffee in the courtyard, the last of the flowers[\s\S]*?still be here\./gi, '{{recovery}}'],
    [/You being in the room is the gift\.[\s\S]*?feel you must\./gi, '{{giftNote}}'],
    [/June in the valley is warm by day[\s\S]*?your shoulders\./gi, '{{attireNotes}}'],
    [/Two days in the Sonoma Valley, and every person who got us here\. Wildwood Oak, June the fourteenth and fifteenth, two thousand and twenty-seven\./gi, '{{venue}} · {{address}} · {{date}}'],
    [/Wildwood Oak · Sonoma Valley · June 14–15, 2027/gi, '{{venue}} · {{date}}'],
    [/Wildwood Oak · Sonoma Valley, California/gi, '{{venue}} · {{address}}'],
    [/Wildwood Oak, Sonoma Valley/gi, '{{venue}}, {{address}}'],
    [/The Orangery, Wildwood Oak/gi, '{{receptionVenue}}'],
    [/The Courtyard, Wildwood Oak/gi, '{{receptionVenue}}'],
    [/Wildwood Oak/gi, '{{venue}}'],
    [/Sonoma Valley · June 14–15, 2027/gi, '{{destination}} · {{date}}'],
    [/Join us in the Sonoma Valley as we marry, under the oaks, with everyone we love close by\./gi, '{{welcome}}'],
    [/Saturday · June 14 · 2027/gi, '{{weekday}} · {{date}}'],
    [/Sunday · June 15 · 2027/gi, '{{date}}'],
    [/Day Two\s*\|\s*\{\{date\}\}/gi, 'After the Ceremony'],
    [/Black tie optional — long dresses, dark suits\. The ceremony is on grass, so heels will sink\. We have watched it happen, and we would much rather you danced\./gi, '{{dressCode}} — {{attireNotes}}'],
    [/Kindly reply before the first of April\. One form per group — whoever is travelling together can answer together\./gi, '{{deadline}}'],
    [/We are holding rooms at the Wildwood Inn, five minutes from the house, and at the Sonoma Ledge in town\. Mention our names when you book, before the first of March\./gi, '{{stay}}'],
    [/Fly into San Francisco or Oakland and drive ninety minutes north\. Shuttles run from both hotels on Saturday afternoon, and bring everyone back at midnight\./gi, '{{transport}}'],
    [/We adore yours\. This one is for grown-ups all the same, and there is a sitter at the Wildwood Inn if you would like an evening off\./gi, '{{faq.0.a}}'],
    [/June 14–15, 2027/gi, '{{date}}'],
    [/Sonoma Valley/gi, '{{destination}}'],
  ],
  'crimson-seal': [
    [/CRESCENT VISTA EVENT PAVILION/g, '{{VENUE}}'],
    [/CRESCENT VISTA EVENT PAVILION/gi, '{{venue}}'],
    [/1275 Skyline Crest Drive/gi, '{{addressLine}}'],
    [/Los Angeles, CA 90032/gi, '{{addressSubline}}'],
    [/^\{\{address\}\}$/g, '{{addressLine}}'],
    [/^\{\{destination\}\}$/g, '{{addressSubline}}'],
    [/AT 04:00 PM/g, 'AT {{TIME}}'],
    [/AT 04:00 PM/gi, 'at {{time}}'],
    [/GOLDEN HORIZON SUITES/g, '{{RECEPTION_VENUE}}'],
    [/GOLDEN HORIZON SUITES/gi, '{{receptionVenue}}'],
    [/\+1 \(323\) 555-7842/g, '{{contact}}'],
    [/\+1 212 555 55 55/g, '{{contact}}'],
    [/^16:00$/g, '{{timeline.0.time}}'],
    [/^THE CEREMONY$/g, '{{TIMELINE.0.TITLE}}'],
    [/^17:00$/g, '{{timeline.1.time}}'],
    [/^COCKTAIL HOUR$/g, '{{TIMELINE.1.TITLE}}'],
    [/^18:30$/g, '{{timeline.2.time}}'],
    [/^DINNER & TOASTS$/g, '{{TIMELINE.2.TITLE}}'],
    [/^20:00$/g, '{{timeline.3.time}}'],
    [/^LET’S PARTY$/g, '{{TIMELINE.3.TITLE}}'],
    [/^23:00$/g, '{{timeline.4.time}}'],
    [/^SPARKLERS SEND-OFF$/g, '{{TIMELINE.4.TITLE}}'],
    [/^SATURDAY$/g, '{{WEEKDAY}}'],
    [/^MAY$/g, '{{MONTH_SHORT}}'],
    [/^16$/g, '{{day}}'],
    [/^2026$/g, '{{year}}'],
  ],
  'sorrento-sun': [
    [/\{\{bride\}\}\s+Marchetti/gi, '{{bride}}'],
    [/Theodore\s+Ashford/gi, '{{groom}}'],
    [/Clara and Theo, home/gi, '{{bride}} & {{groom}}, home'],
    [/dinner, dancing & lemons to follow/gi, 'Dinner & dancing to follow'],
    [/Seven summers, two cities and one very patient/gi, '{{quote}}'],
    [/^lemon tree\.?$/i, ''],
    [/^Marina di Puolo$/i, '{{caption.0}}'],
    [/^she said yes$/i, '{{caption.1}}'],
    [/^the day after$/i, '{{caption.2}}'],
    [/^practising the vows$/i, '{{caption.3}}'],
    [/^the ring, finally$/i, '{{caption.4}}'],
    [/^hold on$/i, '{{caption.5}}'],
    [/^something blue$/i, '{{caption.6}}'],
    [/\{\{destination\}\}, 2026/gi, '{{destination}}'],
    [/A missed ferry/gi, '{{storyMoment.0.title}}'],
    [/A flat with a lemon tree/gi, '{{storyMoment.1.title}}'],
    [/She said yes, twice/gi, '{{storyMoment.2.title}}'],
    [/Once on the beach, and once more when he asked if she was sure\. Back where it started\./gi, '{{storyMoment.2.detail}}'],
    [/Three days, one small town, everyone we love\. Come for all of it, or just the Saturday\./gi, '{{welcome}}'],
    [/^Friday$/i, 'Welcome'],
    [/^Saturday$/i, '{{weekday}}'],
    [/^Sunday$/i, 'After the Day'],
    [/^The garden$/i, '{{venue}}'],
    [/^Welcome aperitivo$/i, '{{timeline.0.title}}'],
    [/Spritz, sunset and a lot of hugging\. Drop in whenever you land; we will be there until late\./gi, '{{timeline.0.detail}}'],
    [/^The ceremony$/i, '{{timeline.1.title}}'],
    [/Please be seated by 16:15\. There will be a fan and a parasol waiting on every chair\./gi, '{{timeline.1.detail}}'],
    [/Dinner under the pergola/gi, '{{timeline.2.title}}'],
    [/One long table, four courses and speeches we have been promised are short\./gi, '{{timeline.2.detail}}'],
    [/The sea terrace · Comfortable shoes/gi, '{{receptionVenue}}'],
    [/^Dancing$/i, '{{timeline.3.title}}'],
    [/A live band until midnight, then a DJ until the neighbours mind\./gi, '{{timeline.3.detail}}'],
    [/^Beach brunch$/i, '{{timeline.4.title}}'],
    [/Swimsuits welcome, sunglasses advised, focaccia guaranteed\. Little ones very welcome\./gi, '{{recovery}}'],
    [/A family villa ten minutes from the town centre\. Ceremony on the lemon terrace, dinner in the garden\./gi, '{{venueNote}}'],
    [/on the cliffs of \{\{destination\}\}/gi, 'in {{destination}}'],
    [/\{\{destination\}\} is easy to reach and hard to leave\. Pick your ticket\./gi, 'Helpful travel and venue details for celebrating with us in {{destination}}.'],
    [/Napoli Garibaldi/gi, '{{destination}}'],
    [/Molo Beverello/gi, '{{venue}}'],
    [/Marina Piccola/gi, '{{address}}'],
    [/^\s*Riviera\s*$/i, '{{dressCode}}'],
    [/^\s*formal\s*$/i, ''],
    [/Light suits, linen, summer dresses\. Colour is very welcome; just leave white to the bride\./gi, '{{attireNotes}}'],
    [/^Stone and grass$/i, 'For Ladies'],
    [/^An outdoor ceremony$/i, 'For Gentlemen'],
    [/^A breeze off the sea$/i, 'For Sponsors & Guests'],
    [/What's the weather like in June\?/gi, "What's the weather like in {{month}}?"],
    [/Is the villa accessible\?/gi, 'Is {{venue}} accessible?'],
    [/Is there transport from the hotels\?/gi, 'Is there transport to {{venue}}?'],
    [/^RSVP \{\{deadline\}\}$/i, '{{rsvpButtonLabel}}'],
    [/Having you there, after a flight and a ferry, is the gift\. If you’d still like to give something, here are two ideas\./gi, '{{giftNote}}'],
    [/One letter per invitation, please, by \{\{deadline\}\}\./gi, '{{deadline}}'],
    [/Saturday is adults only\. Little ones are very welcome at Friday's aperitivo and Sunday's beach brunch, and we can recommend local babysitters\./gi, '{{faq.0.a}}'],
    [/Saturday, the twelfth of June/gi, '{{weekday}}, {{date}}'],
    [/two thousand and twenty-seven/gi, ''],
    [/at half past four in the afternoon/gi, 'at {{time}}'],
    [/Saturday, 12 June 2027/gi, '{{weekday}}, {{date}}'],
    [/the twelfth of June/gi, '{{date}}'],
    [/Via del Capo 14 · Sorrento · Italy/gi, '{{address}}'],
    [/Villa Marisa, Sorrento/gi, '{{venue}}, {{destination}}'],
    [/Villa Marisa/gi, '{{venue}}'],
    [/1 April 2027/gi, '{{deadline}}'],
    [/by 1 April/gi, '{{deadline}}'],
    [/hello@claraandtheo\.com/gi, '{{contact}}'],
    [/12 · 06 · 2027/g, '{{dateNumeric}}'],
    [/11 – 13 June 2027/gi, '{{date}}'],
    [/11 June · Day one/gi, '{{timeline.0.title}}'],
    [/12 June · The wedding/gi, '{{date}} · The Wedding'],
    [/13 June · Day three/gi, '{{timeline.4.title}}'],
    [/Via del Capo 14 · 80067 \{\{destination\}\} · Italy/gi, '{{address}}'],
    [/Bar Marisa terrace · Smart casual/gi, '{{venue}} · {{dressCode}}'],
    [/The lemon terrace · Riviera formal/gi, '{{venue}} · {{dressCode}}'],
    [/Lido Corallo, Marina Grande · Beachwear/gi, '{{receptionVenue}}'],
    [/We met on a pier in Capri[\s\S]*$/gi, '{{story}}'],
    [/Capri, 2020|London, 2023/gi, '{{destination}}'],
    [/Both late, both stuck on the pier\.[\s\S]*$/gi, '{{storyMoment.0.detail}}'],
    [/A fourth-floor walk-up and a potted lemon[\s\S]*$/gi, '{{storyMoment.1.detail}}'],
    [/Naples Airport/gi, 'Getting There'],
    [/Our shuttle leaves the airport on Friday[\s\S]*$/gi, '{{transport}}'],
    [/The Circumvesuviana runs every 30 minutes[\s\S]*$/gi, '{{transport}}'],
    [/Ferries leave Naples harbour[\s\S]*$/gi, '{{transport}}'],
    [/We have held rooms at each\. Quote our code when you book, before 1 March 2027\./gi, '{{stay}}'],
    [/Hotel Corallo|Albergo[\s\S]{0,30}|Casa Fior[\s\S]{0,30}/gi, '{{stay}}'],
    [/From €\d+ \/ night/gi, 'Nearby accommodation'],
    [/1 h 10|70 min|40 min/gi, '{{destination}}'],
    [/The terrace is old stone and the garden is lawn\. Block heels or flats will thank you\./gi, '{{womenNotes}}'],
    [/It will be warm at 16:30\. Parasols, fans and cold water will be waiting at your seat\./gi, '{{menNotes}}'],
    [/It cools down after dark on the terrace\. Bring a light layer for the dancing\./gi, '{{sponsorNotes}}'],
    [/Two weeks in Japan/gi, 'Our Honeymoon Fund'],
    [/Trains, temples and far too much ramen in October\.[\s\S]*$/gi, '{{giftNote}}'],
    [/A few things for the London flat, including a bigger pot for the lemon tree\./gi, 'Thank you for celebrating with us.'],
    [/^185$/g, '{{count.days}}'],
    [/^19:00$/g, '{{timeline.0.time}}'],
    [/^16:30$/g, '{{timeline.1.time}}'],
    [/^18:00$/g, '{{timeline.2.time}}'],
    [/^21:30$/g, '{{timeline.3.time}}'],
    [/^11:00$/g, '{{timeline.4.time}}'],
    [/#ClaraAndTheo/gi, '{{hashtag}}'],
    [/\bCLARATHEO\b/gi, '{{bride}} & {{groom}}'],
    [/Sorrento/gi, '{{destination}}'],
  ],
  'cotswold-manor': [
    [/^Sanctun$/i, '{{monogram}}'],
    [/hello@emmaandjames\.com/gi, '{{contact}}'],
    [/We're getting married in the heart of the English countryside[\s\S]*?where to stay\./gi, '{{welcome}}'],
    [/We have carefully selected several beautiful places to stay near the venue\. We recommend booking early as rooms fill up quickly during the summer season\./gi, '{{stay}}'],
    [/^House$/i, '{{stayTitle}}'],
    [/Charming country inn, five-minute walk from the venue\./gi, '{{stay}}'],
    [/From the very first moment we met[\s\S]*?unwavering love\./gi, '{{story}}'],
    [/Sudeley Castle, Winchcombe, Gloucestershire, GL54 5JD, England/gi, '{{address}}'],
    [/We kindly ask our guests to embrace the timeless elegance of Sudeley Castle with a Formal Attire dress code\.[\s\S]*?celebration\./gi, '{{dressCode}} — {{attireNotes}}'],
    [/A dark suit \(black, navy, or charcoal\) with a dress shirt and tie is recommended\. Black tie is welcome but not required\./gi, '{{menNotes}}'],
    [/An elegant cocktail dress, midi or floor-length gown in soft, refined fabrics\. Hats and fascinators are optional for the ceremony\./gi, '{{womenNotes}}'],
    [/^Ceremony$/i, '{{timeline.0.title}}'],
    [/The ceremony will take place at 2:00 pm in the beautiful walled rose garden of Sudeley Castle\.[\s\S]*?wherever you like\./gi, '{{timeline.0.detail}}'],
    [/^Champagne & Canapés$/i, '{{timeline.1.title}}'],
    [/After the ceremony, join us on the South Terrace for champagne, Pimm’s[\s\S]*?joining in\./gi, '{{timeline.1.detail}}'],
    [/^Dinner$/i, '{{timeline.2.title}}'],
    [/A four-course celebration dinner prepared with love[\s\S]*?chosen wines\./gi, '{{timeline.2.detail}}'],
    [/^Cake & Dessert$/i, '{{timeline.3.title}}'],
    [/Time to cut the cake! Join us for coffee, tea[\s\S]*?evening ahead\./gi, '{{timeline.3.detail}}'],
    [/^Dancing$/i, '{{timeline.4.title}}'],
    [/The dance floor opens with our first dance\. After that[\s\S]*?warmly encouraged\./gi, '{{timeline.4.detail}}'],
    [/^The End$/i, '{{timeline.5.title}}'],
    [/The celebration concludes at midnight\. Taxis can be pre-booked[\s\S]*?home safely\./gi, '{{timeline.5.detail}}'],
    [/Your presence is the greatest gift of all\. However[\s\S]*?chapter together\./gi, '{{giftNote}}'],
    [/Sudeley Castle/gi, '{{venue}}'],
    [/Cotswolds/gi, '{{destination}}'],
    [/LU23456723450023FD34/g, '{{account}}'],
    [/Please reply by April 30th, 2026/gi, '{{deadline}}'],
    [/Jan 14, 2026/gi, '{{date}}'],
    [/June 14th, 2026/gi, '{{date}}'],
    [/^14:00$/g, '{{timeline.0.time}}'],
    [/^14:45$/g, '{{timeline.1.time}}'],
    [/^16:30$/g, '{{timeline.2.time}}'],
    [/^19:30$/g, '{{timeline.3.time}}'],
    [/^20:00$/g, '{{timeline.4.time}}'],
    [/^24:00$/g, '{{timeline.5.time}}'],
  ],
  'travertine': [
    [/Some stories begin with a grand gesture\. Ours began with an ordinary conversation that neither of us wanted to end\./gi, '{{story}}'],
    [/It would mean so much to have you beside us as we begin this new chapter together\. Join us in Rome for a day filled with love, laughter, beautiful moments, and the people who have shaped our story\./gi, '{{welcome}}'],
    [/Join us as we exchange our vows surrounded by timeless architecture, peaceful gardens, and the warm (?:Roman sun|sunlight)\./gi, '{{venueNote}}'],
    [/Following the ceremony, we invite you to enjoy dinner, music, heartfelt toasts, and an evening of celebration beneath the lights\./gi, '{{receptionNote}}'],
    [/^Guest Arrival$/i, '{{timeline.0.title}}'],
    [/Arrive, enjoy a welcome drink, and take your seat before the ceremony begins\./gi, '{{timeline.0.detail}}'],
    [/Join us as we exchange our vows and begin our next chapter together\./gi, '{{timeline.1.detail}}'],
    [/^Aperitivo$/i, '{{timeline.2.title}}'],
    [/Raise a glass, enjoy Italian canapés, and spend time together in the gardens\./gi, '{{timeline.2.detail}}'],
    [/^Dinner & Toasts$/i, '{{timeline.3.title}}'],
    [/A candlelit dinner accompanied by heartfelt speeches from our closest family and friends\./gi, '{{timeline.3.detail}}'],
    [/^First Dance$/i, '{{timeline.4.title}}'],
    [/Meet us on the terrace as we take our first dance as newlyweds\./gi, '{{timeline.4.detail}}'],
    [/^Celebration$/i, '{{timeline.4.title}}'],
    [/The dance floor opens, the music begins, and the celebration continues beneath the (?:Roman|evening) sky\./gi, '{{timeline.4.detail}}'],
    [/^Farewell$/i, '{{timeline.5.title}}'],
    [/One final embrace before we say goodnight\. Thank you for sharing this unforgettable day with us\./gi, '{{timeline.5.detail}}'],
    [/The ceremony and aperitivo are planned for the gardens, while dinner will take place on the covered terrace\. In the event of rain, an indoor arrangement will be available\./gi, '{{venueNote}}'],
    [/Largo di Porta San Pancrazio, Rome, Italy/gi, '{{address}}'],
    [/Villa Aurelia, Rome, Italy/gi, '{{receptionAddress}}'],
    [/Villa Aurelia/gi, '{{venue}}'],
    [/The Garden Terrace/gi, '{{receptionVenue}}'],
    [/4\.00 pm/gi, '{{time}}'],
    [/5\.30 pm/gi, '{{receptionTime}}'],
    [/Please confirm your attendance by 15 June 2027\.[\s\S]*?your place\./gi, '{{deadline}}'],
    [/The dress code is elegant garden attire\. Soft, natural colours and lightweight formalwear are encouraged\. We kindly ask guests to avoid white and ivory\./gi, '{{dressCode}} — {{attireNotes}}'],
    [/Please arrive between 3:30 PM and 3:45 PM\. The ceremony will begin promptly at 4:00 PM\./gi, 'The ceremony begins at {{time}} at {{venue}}.'],
    [/Transfer details will be shared with confirmed guests closer to the wedding date\. Taxis will also be available at the end of the evening\./gi, '{{transport}}'],
    [/^3:30 PM$/i, '{{timeline.0.time}}'],
    [/^4:00 PM$/i, '{{timeline.1.time}}'],
    [/^4:45 PM$/i, '{{timeline.2.time}}'],
    [/^6:00 PM$/i, '{{timeline.3.time}}'],
    [/^8:30 PM$/i, '{{timeline.4.time}}'],
    [/^9:00 PM$/i, '{{timeline.4.time}}'],
    [/^12:00 AM$/i, '{{timeline.5.time}}'],
    [/27 august, 2027/gi, '{{date}}'],
    [/warm Roman sun/gi, 'warm sunlight'],
    [/Roman sky/gi, 'evening sky'],
    [/^rome$/i, '{{destination}}'],
    [/^italy$/i, '{{weekday}}'],
    [/^Aug$/i, '{{monthShort}}'],
    [/^27$/g, '{{day}}'],
    [/^2027$/g, '{{year}}'],
  ],
  'garnet-suite': [
    [/THE GRAND PAVILION/g, '{{VENUE}}'],
    [/The Grand Pavilion,\s*Gulshan/gi, '{{venue}}, {{destination}}'],
    [/The Grand Pavilion/gi, '{{venue}}'],
    [/Gulshan,\s*Dhaka/gi, '{{address}}'],
    [/Gulshan/gi, '{{destination}}'],
    [/at six o’clock in the evening/gi, 'at {{time}}'],
    [/Kindly reply by the first of December/gi, '{{deadline}}'],
    [/Kindly reply by 1 December/gi, '{{deadline}}'],
    [/19 DECEMBER 2026/g, '{{DATE}}'],
    [/Four celebrations,\s*17\s*[–-]\s*20 December/gi, '{{weekday}}, {{date}} · {{time}}'],
    [/DEC 2026/g, '{{MONTH_SHORT}} {{year}}'],
    [/^SATURDAY$/g, '{{WEEKDAY}}'],
    [/^19$/g, '{{day}}'],
    [/^M$/g, '{{brideInitial}}'],
    [/\d+\s+days,\s+\d+\s+hours\s+and\s+\d+\s+minutes\s+to\s+go/gi, '{{count.days}} days, {{count.hours}} hours and {{count.minutes}} minutes to go'],
  ],
  'noir-edition': [
    [/Hudson Garden Estate 88 Riverside Terrace New York, NY 10098/gi, '{{venue}} · {{address}}'],
    [/Following the ceremony, join us for an evening of food, drinks, and dancing in the lodge as we celebrate into the night\./gi, '{{receptionNote}}'],
    [/The dress code is formal \/ cocktail attire\. Please dress comfortably yet appropriately for an elegant celebration\./gi, '{{dressCode}} — {{attireNotes}}'],
    [/Your presence is the greatest gift to us\.[\s\S]*?thank you\./gi, '{{giftNote}}'],
    [/Take a moment to settle in, enjoy a welcome drink, and find your seat before the ceremony begins\./gi, '{{timeline.0.detail}}'],
    [/Join us as we exchange our vows and celebrate the beginning of our next chapter together with family and friends\./gi, '{{timeline.1.detail}}'],
    [/Enjoy drinks, canapés, and conversation while we capture a few photographs before everyone gathers for dinner\./gi, '{{timeline.2.detail}}'],
    [/A shared meal followed by speeches from our closest family and friends as we celebrate together into the evening\./gi, '{{timeline.3.detail}}'],
    [/The dance floor is open! Celebrate with us as the music begins and we dance the night away together\./gi, '{{timeline.4.detail}}'],
    [/As the evening comes to a close, thank you for celebrating with us\.[\s\S]*?wonderful time\./gi, '{{timeline.5.detail}}'],
    [/\[Bank account name\]/gi, '{{accountName}}'],
    [/Acc\. No\. 000 0000 000/gi, '{{account}}'],
    [/\*Please complete RSVP by 15th October/gi, '{{deadline}}'],
    [/contact@email\.com/gi, '{{contact}}'],
    [/\{\{bride\}\}@gmail\.com/gi, '{{contact}}'],
    [/\+1 929 420 1011/g, '{{contactSecondary}}'],
    [/\+1 \(646\) 555-0199/g, '{{contact}}'],
    [/For guests traveling from out of town, we recommend booking early\. There are a range of options on Airbnb or hotels available\./gi, '{{stay}}'],
    [/^3:00 pm$/i, '{{timeline.0.time}}'],
    [/^Guests arrive$/i, '{{timeline.0.title}}'],
    [/^4:00 pm$/i, '{{timeline.1.time}}'],
    [/^Ceremony$/i, '{{timeline.1.title}}'],
    [/^5:00 pm$/i, '{{timeline.2.time}}'],
    [/^Cocktail hour$/i, '{{timeline.2.title}}'],
    [/^6:00 pm$/i, '{{timeline.3.time}}'],
    [/^Dinner & toasts$/i, '{{timeline.3.title}}'],
    [/^8:00 pm$/i, '{{timeline.4.time}}'],
    [/^Dancing$/i, '{{timeline.4.title}}'],
    [/^12:00 am$/i, '{{timeline.5.time}}'],
    [/^Departure$/i, '{{timeline.5.title}}'],
  ],
};

function textOf(n) {
  if (!n) return '';
  if (typeof n === 'string') return n;
  return (n.children || []).map(textOf).join('');
}

function setOnlyLeafText(node, value) {
  if (!node || typeof node === 'string') return;
  if (!node.children || node.children.length === 0) {
    node.children = [value];
    return;
  }
  if (node.children.length === 1 && typeof node.children[0] === 'string') {
    node.children[0] = value;
    return;
  }
  if (node.children.length === 1 && typeof node.children[0] === 'object') {
    setOnlyLeafText(node.children[0], value);
    return;
  }
  node.children = [value];
}

function collapseSplitCoupleNamesAndMonograms(node, couple) {
  if (!node || typeof node === 'string' || node.slot === 'rsvp') return;
  const [bride, groom] = couple;
  const raw = textOf(node).replace(/\s+/g, ' ').trim();
  const compact = raw.replace(/\s+/g, '').toLowerCase();
  const b = bride.toLowerCase();
  const g = groom.toLowerCase();
  const bI = b[0];
  const gI = g[0];

  // Bind split 3-part monograms like ['E ', <span>&</span>, ' J'] or [<div>C</div>, <div>&</div>, <div>O</div>]
  if (
    compact === `${bI}&${gI}` &&
    Array.isArray(node.children) &&
    node.children.length === 3 &&
    textOf(node.children[0]).trim().toLowerCase() === bI &&
    textOf(node.children[1]).trim() === '&' &&
    textOf(node.children[2]).trim().toLowerCase() === gI
  ) {
    const replaceLeaf = (child, token) => {
      if (typeof child === 'string') return child.replace(/[A-Za-z]/, token);
      if (child && Array.isArray(child.children) && child.children.length === 1) {
        child.children[0] = replaceLeaf(child.children[0], token);
      }
      return child;
    };
    node.children[0] = replaceLeaf(node.children[0], '{{brideInitial}}');
    node.children[2] = replaceLeaf(node.children[2], '{{groomInitial}}');
    return;
  }

  const isSplitContainer =
    Array.isArray(node.children) &&
    node.children.length >= 2 &&
    node.children.every(c => (typeof c === 'string' ? c.trim().length <= 2 : c.tag === 'span' && textOf(c).trim().length <= 6));

  if (isSplitContainer && !raw.includes('{{')) {
    const letters = raw.replace(/[^A-Za-z]/g, '');
    const allCaps = letters.length > 0 && letters === letters.toUpperCase();
    const bTok = allCaps ? '{{BRIDE}}' : '{{bride}}';
    const gTok = allCaps ? '{{GROOM}}' : '{{groom}}';
    if (compact === b) { node.children = [bTok]; return; }
    if (compact === g) { node.children = [gTok]; return; }
    if (compact === `${b}&`) { node.children = [`${bTok} &`]; return; }
    if (compact === `&${g}`) { node.children = [`& ${gTok}`]; return; }
    if (compact === `${b}&${g}`) { node.children = [`${bTok} & ${gTok}`]; return; }
  }
  node.children?.forEach(c => collapseSplitCoupleNamesAndMonograms(c, couple));
}

function collapseSplitBlocks(node, splitRules) {
  if (!node || typeof node === 'string' || node.slot === 'rsvp' || !splitRules.length) return;
  if (['h1', 'h2', 'h3', 'h4', 'p', 'span'].includes(node.tag) && node.children?.length >= 2) {
    const joined = textOf(node).replace(/\s+/g, ' ').trim();
    const compact = joined.replace(/\s+/g, '');
    for (const [re, replacement] of splitRules) {
      if (re.test(joined) || re.test(compact)) {
        node.children = [replacement];
        return;
      }
    }
  }
  node.children?.forEach(c => collapseSplitBlocks(c, splitRules));
}

/**
 * Date-agnostic live countdown binding for both inline split-span countdowns
 * (Como Noir `281 days 19 hrs 28 min 10 sec`, Siena Script `182 : 09 : 43 : 16`)
 * and paired digit+label countdown blocks (Sorrento Sun, Garnet Suite).
 */
function bindCountdownNodes(tree) {
  // 1. Inline split-span countdowns preserving exact Framer unit/colon styling spans
  const walkInline = n => {
    if (!n || typeof n === 'string' || n.slot === 'rsvp') return;
    if (['p', 'h1', 'h2', 'h3', 'h4', 'div'].includes(n.tag) && Array.isArray(n.children) && n.children.length >= 5) {
      const joined = textOf(n).replace(/\s+/g, ' ').trim();
      // Como Noir: "281 days 19 hrs 28 min 10 sec"
      if (/^\d{1,4}\s*days\s+\d{1,2}\s*hrs\s+\d{1,2}\s*min\s+\d{1,2}\s*sec$/i.test(joined)) {
        const tokens = ['{{count.days}}', '{{count.hours}}', '{{count.minutes}}', '{{count.seconds}}'];
        let tIdx = 0;
        n.children = n.children.map(ch => {
          if (typeof ch === 'string' && /^\s*\d{1,4}\s*$/.test(ch) && tIdx < tokens.length) {
            return ch.replace(/\d{1,4}/, tokens[tIdx++]);
          }
          return ch;
        });
        return;
      }
      // Siena Script: "182 : 09 : 43 : 16"
      if (/^\d{1,4}\s*:\s*\d{1,2}\s*:\s*\d{1,2}\s*:\s*\d{1,2}$/.test(joined)) {
        const tokens = ['{{count.days}}', '{{count.hours}}', '{{count.minutes}}', '{{count.seconds}}'];
        let tIdx = 0;
        n.children = n.children.map(ch => {
          if (typeof ch === 'string' && /^\s*\d{1,4}\s*$/.test(ch) && tIdx < tokens.length) {
            return ch.replace(/\d{1,4}/, tokens[tIdx++]);
          }
          return ch;
        });
        return;
      }
    }
    n.children?.forEach(walkInline);
  };
  walkInline(tree);

  // 2. Paired digit + unit-label countdowns
  const flat = [];
  const collect = n => {
    if (!n || typeof n === 'string') return;
    if (n.children?.length === 1 && typeof n.children[0] === 'string') flat.push(n);
    n.children?.forEach(collect);
  };
  collect(tree);
  for (let i = 1; i < flat.length; i++) {
    const label = flat[i].children[0].trim().toLowerCase();
    const prev = flat[i - 1].children[0].trim();
    const map = { days: 'days', hours: 'hours', hrs: 'hours', minutes: 'minutes', min: 'minutes', seconds: 'seconds', sec: 'seconds' };
    if (/^\d{1,4}$/.test(prev) && map[label]) {
      flat[i - 1].binding = `count.${map[label]}`;
      flat[i - 1].children = [`{{count.${map[label]}}}`];
    }
  }
}

/**
 * Structural template-specific fixes that require parent/sibling context
 * (runs idempotently on both freshly-captured and previously-bound JSONs).
 */
function applyStructuralFixes(tree, slug) {
  const walk = n => {
    if (!n || typeof n === 'string' || n.slot === 'rsvp') return;
    const fName = n.attrs?.['data-framer-name'] || '';

    // ── SIENA SCRIPT ──────────────────────────────────────────────────────
    if (slug === 'siena-script') {
      // Only bind <p>The ceremony</p> inside the schedule list (keep <h3>The ceremony</h3> heading)
      if (n.tag === 'p' && textOf(n).trim() === 'The ceremony') {
        n.children = ['{{timeline.1.title}}'];
      }
      // Clean smashed RSVP contact paragraph ("{{deadline}}{{contact}} and we will get back to you between tastings.")
      if (n.tag === 'p' && Array.isArray(n.children) && textOf(n).includes('between tastings')) {
        const linkChild = n.children.find(c => typeof c === 'object' && c.tag === 'a');
        n.children = linkChild
          ? ['{{deadline}}. Questions? Write to ', linkChild, '.']
          : ['{{deadline}}. Questions? Write to {{contact}}.'];
      }
    }

    // ── CEDAR VERSE ───────────────────────────────────────────────────────
    if (slug === 'cedar-verse') {
      // Fix "The children" sibling body (was previously bound to {{attireNotes}})
      if (fName === 'Copy' && Array.isArray(n.children) && n.children.length >= 2) {
        const titleTxt = textOf(n.children[0]).trim();
        if (titleTxt === 'The children') {
          setOnlyLeafText(n.children[1], '{{faq.0.a}}');
        }
      }
      // Fix duplicated footer couple link ("{{bride}} & {{groom}} · {{date}} | <a>{{bride}} & {{groom}}</a>")
      if (n.tag === 'p' && Array.isArray(n.children) && textOf(n).includes('{{bride}} & {{groom}} · {{date}}')) {
        const linkChild = n.children.find(c => typeof c === 'object' && c.tag === 'a');
        if (linkChild) {
          linkChild.attrs = { ...(linkChild.attrs || {}), href: '#top' };
          delete linkChild.attrs.target;
          linkChild.children = ['{{venue}}'];
        }
      }
    }

    // ── TRAVERTINE ────────────────────────────────────────────────────────
    if (slug === 'travertine') {
      // Fix doubled {{year}} in hero "Date and place" ([destination, Date(monthShort day year), year -> weekday])
      if (fName === 'Date and place' && Array.isArray(n.children) && n.children.length === 3) {
        const thirdTxt = textOf(n.children[2]).trim();
        if (thirdTxt === '{{year}}' || /^italy$/i.test(thirdTxt)) {
          const replaceYear = node => {
            if (!node || typeof node === 'string') return;
            if (Array.isArray(node.children)) {
              node.children = node.children.map(ch => (ch === '{{year}}' || (typeof ch === 'string' && /^italy$/i.test(ch.trim())) ? '{{weekday}}' : ch));
              node.children.forEach(replaceYear);
            }
          };
          replaceYear(n.children[2]);
        }
      }
    }

    // ── NOIR EDITION ──────────────────────────────────────────────────────
    if (slug === 'noir-edition') {
      // Deduplicate "Contact {{bride}} at {{contact}} or {{contact}}"
      if (n.tag === 'p' && Array.isArray(n.children) && /Contact \{\{bride\}\} at \{\{contact\}\} or \{\{contact\}\}/i.test(textOf(n))) {
        const firstLink = n.children.find(c => typeof c === 'object' && c.tag === 'a');
        if (firstLink) {
          firstLink.children = ['{{contact}}'];
          n.children = ['Questions? Reach out to ', firstLink, '.'];
        } else {
          n.children = ['Questions? Reach out to {{contact}}.'];
        }
      }
      // Deduplicate bottom Contact bar: Number -> {{contactSecondary}}, Email -> {{contact}}
      if (fName === 'Number') {
        const setContactSecondary = node => {
          if (!node || typeof node === 'string') return;
          if (Array.isArray(node.children)) {
            node.children = node.children.map(ch => (ch === '{{contact}}' ? '{{contactSecondary}}' : ch));
            node.children.forEach(setContactSecondary);
          }
        };
        setContactSecondary(n);
      }
    }

    // ── SORRENTO SUN ──────────────────────────────────────────────────────
    if (slug === 'sorrento-sun') {
      // 1. Restore subtle 7% paper-grain SVG texture (remove mistaken bgPhotoIndex that tiled couple photos!)
      if (
        (typeof n.bgPhotoIndex === 'number' && n.style?.backgroundRepeat === 'repeat') ||
        (n.attrs?.['aria-hidden'] === 'true' && n.style?.backgroundRepeat === 'repeat' && n.style?.pointerEvents === 'none')
      ) {
        delete n.bgPhotoIndex;
        n.style = {
          ...(n.style || {}),
          backgroundImage: SORRENTO_GRAIN_SVG,
          backgroundRepeat: 'repeat',
          pointerEvents: 'none',
        };
      }

      // 2. Remove `reveal` from outer #gallery container so position:sticky on Pin works cleanly
      if (fName === 'Gallery' && n.attrs?.id === 'gallery') {
        delete n.reveal;
      }

      // 3. Invitation Reply card: avoid duplicating "Kindly reply" + clipping right edge
      if (fName === 'Reply card') {
        const replaceReplyDeadline = node => {
          if (!node || typeof node === 'string') return;
          if (Array.isArray(node.children)) {
            node.children = node.children.map(ch => (ch === '{{deadline}}' ? '{{deadlineShort}}' : ch));
            node.children.forEach(replaceReplyDeadline);
          }
        };
        replaceReplyDeadline(n);
      }

      // 4. Invitation card: remove duplicated "{{year}}" after "{{weekday}}, {{date}}"
      if (fName === 'Invitation card') {
        const stripExtraYear = node => {
          if (!node || typeof node === 'string') return;
          if (node.tag === 'p' && Array.isArray(node.children) && textOf(node).includes('{{weekday}}, {{date}}')) {
            node.children = ['{{weekday}}, {{date}}'];
            return;
          }
          node.children?.forEach(stripExtraYear);
        };
        stripExtraYear(n);
      }

      // 5. Dress code Notes (i., ii., iii.) -> bind to QuickWeds For Ladies / For Gentlemen / For Sponsors & Guests
      if (fName === 'Notes' && Array.isArray(n.children)) {
        const noteNodes = n.children.filter(c => typeof c === 'object' && c.attrs?.['data-framer-name'] === 'Note');
        const noteSpecs = [
          ['For Ladies', '{{womenNotes}}'],
          ['For Gentlemen', '{{menNotes}}'],
          ['For Sponsors & Guests', '{{sponsorNotes}}'],
        ];
        noteNodes.forEach((noteNode, idx) => {
          if (!noteSpecs[idx]) return;
          const [title, body] = noteSpecs[idx];
          const setNote = node => {
            if (!node || typeof node === 'string') return;
            if (node.tag === 'h3') setOnlyLeafText(node, title);
            else if (node.tag === 'p' && !/^[ivx]+\.$/i.test(textOf(node).trim())) setOnlyLeafText(node, body);
            node.children?.forEach(setNote);
          };
          setNote(noteNode);
        });
      }

      // 6. Travel & stay: make the 3 Ticket cards distinct & aligned (Getting There / Ceremony / Reception)
      if (fName === 'Tickets' || (Array.isArray(n.children) && n.children.some(c => typeof c === 'object' && textOf(c).includes('By car or shuttle')))) {
        const tickets = [];
        const collectTickets = node => {
          if (!node || typeof node === 'string') return;
          if (node.attrs?.['data-framer-name'] === 'Ticket') { tickets.push(node); return; }
          node.children?.forEach(collectTickets);
        };
        collectTickets(n);
        if (tickets.length === 3) {
          const specs = [
            { mode: 'Getting there', big: '{{venue}}', sub: 'travel & arrival', l1: 'Destination', v1: '{{destination}}', l2: 'Address', v2: '{{address}}', body: '{{transport}}' },
            { mode: 'The ceremony', big: '{{date}}', sub: 'save the date', l1: 'Day', v1: '{{weekday}}', l2: 'Time', v2: '{{time}}', body: '{{venueNote}}' },
            { mode: 'The reception', big: '{{receptionVenue}}', sub: 'dinner & dancing', l1: 'Time', v1: '{{receptionTime}}', l2: 'Location', v2: '{{receptionAddress}}', body: '{{receptionNote}}' },
          ];
          tickets.forEach((tNode, idx) => {
            const spec = specs[idx];
            const ps = [];
            const gatherP = x => {
              if (!x || typeof x === 'string') return;
              if (x.tag === 'p') ps.push(x);
              else x.children?.forEach(gatherP);
            };
            gatherP(tNode);
            if (ps.length >= 8) {
              setOnlyLeafText(ps[0], spec.mode);
              setOnlyLeafText(ps[1], spec.big);
              setOnlyLeafText(ps[2], spec.sub);
              setOnlyLeafText(ps[3], spec.l1);
              setOnlyLeafText(ps[4], spec.v1);
              setOnlyLeafText(ps[5], spec.l2);
              setOnlyLeafText(ps[6], spec.v2);
              setOnlyLeafText(ps[7], spec.body);
            }
          });
        }
      }

      // 7. Travel & stay: bind the 3 Hotel cards distinctly (stay.0, stay.1, stay.2) — no repeated {{stay}} or fake walk times
      if (/^Hotel\s*\//i.test(fName)) {
        const idx = (n.className || '').includes('framer-a8q81e')
          ? 0
          : (n.className || '').includes('framer-a4fus9')
            ? 1
            : (n.className || '').includes('framer-tqyeku')
              ? 2
              : -1;
        if (idx >= 0) {
          n.attrs['data-ed-stay-index'] = String(idx);
          const ps = [];
          const hs = [];
          const gather = x => {
            if (!x || typeof x === 'string') return;
            if (x.tag === 'h4') hs.push(x);
            else if (x.tag === 'p' && textOf(x).trim() && textOf(x).trim().toLowerCase() !== 'book a room') ps.push(x);
            x.children?.forEach(gather);
          };
          gather(n);
          if (hs[0]) setOnlyLeafText(hs[0], `{{stay.${idx}.title}}`);
          if (ps[0]) setOnlyLeafText(ps[0], `{{stay.${idx}.tag}}`);
          if (ps[1]) setOnlyLeafText(ps[1], `{{stay.${idx}.detail}}`);
          if (ps[2]) setOnlyLeafText(ps[2], `{{stay.${idx}.meta}}`);
        }
      }

      // 8. Questions card: bind all 6 questions cleanly & remove duplicate static Answer on row 0 (managed dynamically by React)
      if (fName === 'Questions card' && Array.isArray(n.children)) {
        let qIdx = 0;
        const walkQ = node => {
          if (!node || typeof node === 'string') return;
          if (/^(Open|Closed)\b/i.test(node.attrs?.['data-framer-name'] || '')) {
            const idx = qIdx++;
            node.attrs['data-ed-faq-index'] = String(idx);
            // Strip pre-baked static Answer div so React renders a single clean toggleable answer
            if (Array.isArray(node.children)) {
              node.children = node.children.filter(c => !(typeof c === 'object' && c.attrs?.['data-framer-name'] === 'Answer'));
            }
            const qRow = node.children?.find(c => typeof c === 'object' && c.attrs?.['data-framer-name'] === 'Question row');
            if (qRow) {
              qRow.attrs['data-ed-faq-index'] = String(idx);
              // Update question paragraph text to dynamic {{faq.N.q}}
              const setQText = x => {
                if (!x || typeof x === 'string') return;
                if (x.tag === 'p') {
                  const t = textOf(x).trim();
                  if (t && !/^[ivx]+\.$/i.test(t)) {
                    setOnlyLeafText(x, `{{faq.${idx}.q}}`);
                  }
                }
                x.children?.forEach(setQText);
              };
              setQText(qRow);
            }
            return;
          }
          node.children?.forEach(walkQ);
        };
        walkQ(n);
      }

      // 9. Mark individual frames, Polaroids, Cards, Tickets, Swatches & Gifts for smooth scroll reveal
      if (
        ['Reply card', 'Invitation card', 'Countdown', 'Moment', 'Plaque', 'Palette', 'Notes', 'Ticket', 'Questions card'].includes(fName) ||
        /^Hotel\s*\//i.test(fName) ||
        /^Gift\s*\//i.test(fName) ||
        /^Day\s*\//i.test(fName) ||
        fName === '4:5' ||
        fName === '1:1'
      ) {
        n.attrs = { ...(n.attrs || {}), 'data-ed-frame-reveal': 'true' };
      }
    }

    n.children?.forEach(walk);
  };
  walk(tree);
}

function applyRules(node, rules) {
  if (!node) return node;
  if (typeof node === 'string') {
    let out = node;
    for (const [re, rep] of rules) out = out.replace(re, rep);
    return out;
  }
  if (node.slot === 'rsvp') return node;
  if (node.attrs) {
    for (const k of Object.keys(node.attrs)) {
      if (/^x_/i.test(k)) delete node.attrs[k];
    }
    if (typeof node.attrs.href === 'string') {
      const h = node.attrs.href;
      if (/^(?:mailto|tel):/i.test(h)) {
        node.attrs.href = '#rsvp';
      } else if (/calendar\.google\.com/i.test(h)) {
        node.attrs.href = 'https://calendar.google.com/calendar/render';
      } else if (/maps\.google\.com|google\.com\/maps/i.test(h)) {
        node.attrs.href = 'https://www.google.com/maps';
      } else if (/honeyfund\.com|zola\.com/i.test(h)) {
        node.attrs.href = '#gifts';
      } else if (/booking\.com|trenord\.it|designbyflor\.art|airbnb\.ru|instagram\.com|pinterest\.com|facebook\.com|x\.com/i.test(h)) {
        node.attrs.href = '#rsvp';
      }
    }
    for (const k of ['alt', 'aria-label', 'title', 'data-framer-name']) {
      if (typeof node.attrs[k] === 'string') {
        let out = node.attrs[k];
        for (const [re, rep] of rules) out = out.replace(re, rep);
        node.attrs[k] = out;
      }
    }
  }
  if (node.children) {
    node.children = node.children.map(child => applyRules(child, rules));
  }
  return node;
}

function bindAllMediaAndStripReferenceSrc(tree) {
  let nextIdx = 0;
  const walk = n => {
    if (!n || typeof n === 'string') return;
    if (n.tag === 'video') {
      n.tag = 'img';
      n.attrs = { alt: '{{bride}} & {{groom}} wedding moment', decoding: 'async', src: '' };
      n.photoIndex = nextIdx++;
      n.kenBurns = true;
      n.children = [];
      return;
    }
    if (n.tag === 'img') {
      const src = String(n.attrs?.src || '');
      // Preserve strictly whitelisted pure decorative ornaments (/editorial/ornaments/)
      if (n.ornament && src.startsWith('/templates/cinematic/editorial/ornaments/')) {
        return;
      }
      if (
        typeof n.photoIndex === 'number' ||
        /^https?:\/\//i.test(src) ||
        src.includes('/editorial/assets/') ||
        /\.(webp|jpe?g|png|avif)$/i.test(src)
      ) {
        n.photoIndex = nextIdx++;
        // Strip reference asset path & reference alt descriptions completely
        n.attrs.src = '';
        n.attrs.alt = '{{bride}} & {{groom}} wedding photo';
      }
    }
    // Never mistake inline SVG data URIs (which include xmlns='http://www.w3.org/2000/svg') for couple photos!
    if (
      typeof n.style?.backgroundImage === 'string' &&
      !/^url\(["']?data:/i.test(n.style.backgroundImage) &&
      (/https?:\/\//i.test(n.style.backgroundImage) || n.style.backgroundImage.includes('/editorial/assets/'))
    ) {
      n.bgPhotoIndex = nextIdx++;
      n.style.backgroundImage = 'none';
    }
    n.children?.forEach(walk);
  };
  walk(tree);
}

for (const slug of SLUGS) {
  const filePath = `public/templates/cinematic/editorial/${slug}.json`;
  const scene = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const rules = RULES[slug] || [];
  const splitRules = SPLIT_BLOCK_RULES[slug] || [];

  if (scene.svgTemplates) {
    scene.svgTemplates = applyRules(scene.svgTemplates, rules);
  }

  for (const variant of Object.values(scene.variants)) {
    if (!variant) continue;
    for (const key of ['closed', 'open', 'menu']) {
      if (!variant[key]) continue;
      collapseSplitCoupleNamesAndMonograms(variant[key], COUPLES[slug]);
      collapseSplitBlocks(variant[key], splitRules);
      variant[key] = applyRules(variant[key], rules);
      bindCountdownNodes(variant[key]);
      applyStructuralFixes(variant[key], slug);
      bindAllMediaAndStripReferenceSrc(variant[key]);
    }
  }

  fs.writeFileSync(filePath, JSON.stringify(scene));
  console.log(`Bound & aligned all dynamic fields in ${slug}.json`);
}

// Remove unused reference photo/video files from public/templates/cinematic/editorial/assets (keep ONLY web fonts)
const assetsDir = 'public/templates/cinematic/editorial/assets';
let removedCount = 0;
if (fs.existsSync(assetsDir)) {
  for (const file of fs.readdirSync(assetsDir)) {
    if (!/\.(woff2?|ttf|otf|eot)$/i.test(file)) {
      fs.unlinkSync(path.join(assetsDir, file));
      removedCount++;
    }
  }
}
console.log(`Removed ${removedCount} original reference photo/video files from ${assetsDir} (fonts preserved).`);
