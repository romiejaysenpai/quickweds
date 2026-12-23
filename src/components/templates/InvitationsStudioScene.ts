import type { Wedding } from '@/types/wedding';
import { invitationInitials } from '@/lib/invitation-content';
import { formatWeddingDate } from './shared';
import type { StudioBindings } from './InvitationsStudioBindings';

export const STUDIO_ROOT = '/templates/cinematic/istudio/';
// Scene files use stable names under the immutable template asset route.
export const STUDIO_REVISION = '?v=20261222-sections2';
export const localMedia = (path?: string) => Boolean(path && /^\/templates\/cinematic\/istudio\/assets\/[\w-]+\.(?:webp|png|jpe?g|gif|avif|svg|webm|mp4|mp3|m4a)$/i.test(path));
export type Scene = { tag: string; attrs: Record<string, string>; children: (Scene | string)[] };
type States = { closed: Scene; opening: Scene; opened: Scene; closing?: Scene };
type Variant = States & { duration: number; personalized: States;
  full?: { opened: Scene; personalized: Pick<States, 'opened' | 'closing'> };
};
export type StudioDetails = { headingFont?: string; bodyFont?: string; ornament?: string; background?: string; art?: string[]; dark?: boolean };
export type StudioDocument = { mobile: Variant; desktop: Variant; music?: string; details?: StudioDetails; sampleDate?: string; sampleTime?: string };

// Measure after local fonts settle. Longer names can wrap as a last resort.
export function fitCoupleNames(doc: Document) {
  const view = doc.defaultView;
  if (!view) return;
  const names = [...doc.querySelectorAll<HTMLElement>('[data-couple]:not([aria-hidden="true"])')];
  const original = names.map(el => el.style.cssText);
  let disposed = false;
  function fit() {
    if (!view || disposed) return;
    names.forEach((el, i) => {
      const parent = el.parentElement;
      if (!parent || !parent.clientWidth) return;
      el.style.cssText = original[i];
      const type = view.getComputedStyle(el);
      const size = parseFloat(type.fontSize);
      if (size < 14) return;
      const style = view.getComputedStyle(parent);
      const row = style.display.includes('flex') && style.flexDirection.startsWith('row');
      const peers = row ? parent.querySelectorAll(':scope > [data-couple]').length : 1;
      const widthLimit = Math.min(view.innerWidth - 40, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      const available = peers > 1 ? (widthLimit - 36) / peers : widthLimit;
      const measure = el.cloneNode(true) as HTMLElement;
      measure.style.cssText += ';position:fixed;display:block;visibility:hidden;width:max-content;max-width:none;white-space:nowrap;animation:none';
      parent.appendChild(measure);
      const width = measure.offsetWidth;
      measure.remove();
      if (width > available && available > 0) {
        const spacing = parseFloat(type.letterSpacing);
        if (spacing > size * .04) el.style.letterSpacing = '.04em';
        el.style.fontSize = Math.max(15, size * Math.max(.57, .95 * available / width)) + 'px';
        el.style.maxWidth = available + 'px';
        el.style.minWidth = '0';
        el.style.whiteSpace = 'normal';
        el.style.textWrap = 'balance';
        el.style.overflowWrap = 'anywhere';
        el.style.marginInline = 'auto';
      }
    });
  }
  // Reading layout before fonts.ready makes the browser discover the new faces.
  doc.body.getBoundingClientRect();
  void doc.fonts.ready.then(fit);
  view.addEventListener('resize', fit);
  return () => { disposed = true; view.removeEventListener('resize', fit); };
}

export function invitationTokens(wedding: Wedding): Record<string, string> {
  const { bride_name: bride, groom_name: groom, wedding_date: date } = wedding;
  const [initialOne, initialTwo] = invitationInitials(wedding);
  const part = (format?: Intl.DateTimeFormatOptions) => formatWeddingDate(date, format);
  return {
    bride, groom, names: [bride, groom].filter(Boolean).join(' & '),
    initialOne, initialTwo, initials: [initialOne, initialTwo].filter(Boolean).join(' & '),
    date: part(), time: wedding.wedding_time, day: part({ day: '2-digit' }),
    month: part({ month: '2-digit' }), monthName: part({ month: 'long' }), monthShort: part({ month: 'short' }),
    year: part({ year: 'numeric' }), yearShort: part({ year: '2-digit' }), weekday: part({ weekday: 'long' }),
    venue: wedding.venue_name, city: wedding.venue_address || wedding.venue_name, address: wedding.venue_address || '',
  };
}

// Only the encoded registry slug enters this shell. WebKit blocks callbacks
// inside script-free frames, so let the browser load CSS before iframe.onload.
export function studioShell(slug: string) {
  return `<!doctype html><html lang="en"><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' https: http: blob: data:; media-src 'self'; form-action 'none'; base-uri 'none'">
<style>
html { overflow-x:clip; overflow-y:hidden }
html[data-flow], html[data-flow] body { height:auto!important; min-height:0!important }
html[data-flow] body { overflow:visible!important; overflow-wrap:anywhere }
html[data-flow] :is([data-count],[data-calendar] span) { white-space:nowrap }
html[data-flow][data-no-photo] body { background:#fffcf8; color:#2f2924 }
html[data-flow][data-no-photo] .t044 { background:#faf3e8 }
/* Later photo slots may be empty even when the hero has a portrait. */
html[data-flow][data-personal] .t044 [data-chapter="venue"] { background-color:#695640 }
html[data-flow][data-personal] .t045 [data-chapter="countdown"] { background-color:#4a3430 }
html[data-flow][data-personal] .t045 [data-chapter="countdown"] [data-count] + span { color:#f7e8e1 }
html[data-flow][data-personal] .t045 [data-if="eventTime"] { color:#885752 }
html[data-flow][data-personal] .t050 [data-if="eventTime"] { color:#655e54 }
html[data-flow][data-personal] .t057 [data-chapter="countdown"] { background-color:#313339 }
html[data-flow][data-personal] .t039 [data-chapter="countdown"] { background-color:#655249 }
html[data-personal] .t057 [data-chapter="countdown"] h2 { padding-inline:1rem; text-wrap:balance }
html[data-personal] .t044 [data-chapter="venue"] > img[data-photo] + div,
html[data-personal] .t057 [data-chapter="countdown"] > img[data-photo] + div,
html[data-personal] .t039 [data-chapter="countdown"] > [aria-hidden="true"] { background-color:rgba(0,0,0,.58)!important }
html[data-flow][data-personal] .t039 [data-chapter="countdown"] { color:white }
html[data-personal] [data-live-text] { white-space:pre-line!important; max-width:100%; text-wrap:balance }
html[data-flow] :is(.t045,.t057,.t063) .fixed { position:absolute!important }
@media (min-width:640px) {
  /* These portrait designs share one backdrop with the parent page. */
  html[data-flow]:has(:is(.t060,.t061,.t063)),
  html[data-flow] body:has(:is(.t060,.t061,.t063)),
  html[data-flow] :is(.t060,.t061,.t063) { background:transparent!important }
  html[data-flow] :is(.t060-backdrop,.t061-backdrop,.t063-backdrop) { display:none!important }
  html[data-flow] body:has(:is(.t060,.t061,.t063)) > footer {
    width:100%; max-width:max(360px,calc(100svh * 9 / 16)); margin-inline:auto
  }
}
html[data-flow="closing"] body :is(.min-h-screen,.min-h-svh,[class*="min-h-[100svh]"]) { min-height:0!important }
html[data-personal] .t050 main > section:first-of-type { padding-block: 4svh }
html[data-personal] .t050 div:has(> .t050-arch) { max-height: 56svh }
.t048 [data-row="events"]:nth-child(even) > :first-child { order:2 }
.t048 [data-row="events"]:nth-child(even) > :last-child { order:-1 }
.t050 [data-row="events"]:nth-child(even) > div { margin-left:0; margin-right:auto; text-align:right; padding-left:0; padding-right:1.5rem }
@media (max-width:359px) {
  .t050 .mt-3[class~="tracking-[0.32em]"] { font-size:9px; letter-spacing:.12em; padding-left:0 }
}
.t043 [data-row="venues"] > :first-child:not(:has(img)) { height:9rem; background:#23242b }
.t043 [data-row="venues"] > :first-child:not(:has(img,[data-if="placeTime"])) { display:none }
.t043 [data-row="venues"] > :first-child:not(:has(img)) [data-if="placeTime"] { inset:0; display:grid; place-items:center; font-size:clamp(2rem,10vw,4rem) }
/* Only assigned venue uploads have an index. Leave original illustrations alone. */
html[data-personal] [data-row="venues"] img[data-venue-photo]:not([data-venue-photo=""]) {
  display:block; margin-inline:auto; max-width:100%; max-height:min(76vw,20rem);
  width:auto; height:auto; object-fit:contain; object-position:center; mix-blend-mode:normal; filter:none;
}
html[data-personal] .t047 [data-row="venues"] img[data-venue-photo]:not([data-venue-photo=""]) {
  max-width:min(92%,21rem); max-height:min(65vw,16rem); margin-block:.5rem;
  padding:4px; background:#fbf7ef; border:1px solid #b89b74; box-shadow:0 5px 16px #7651281f;
}
html[data-personal] .t043 [data-row="venues"] > :first-child:has(img[data-venue-photo]) { height:clamp(13rem,76vw,20rem); }
html[data-personal] .t043 [data-row="venues"] img[data-venue-photo]:not([data-venue-photo=""]) { width:100%; height:100%; max-height:none; }
html[data-personal] .t049 [data-row="venues"] > :has(> img[data-venue-photo]:not([data-venue-photo=""])) { max-width:100%; }
@media (max-width:480px) {
  html[data-personal] .t039 [data-chapter="countdown"] div:has(> [data-count]) { padding-inline:2vw; }
  html[data-personal] .t039 [data-chapter="countdown"] [data-count] + span { white-space:nowrap; font-size:min(2.8vw,.68rem); }
  html[data-personal] .t043 [data-row="venues"]:has(img[data-venue-photo]) [data-if="placeTime"] {
    left:1rem; bottom:1rem; font-size:2rem; background:#171719a8; padding:.25em .4em;
  }
  html[data-personal] .t043 [data-row="venues"]:has(img[data-venue-photo]) > :last-child { padding-inline:1.25rem; }
  html[data-personal] .t043 [data-row="venues"]:has(img[data-venue-photo]) [data-action="map"] { padding-inline:1rem; letter-spacing:.22em; }
}
@media (prefers-reduced-motion: reduce) { *,*::before,*::after {animation:none!important;transition:none!important;scroll-behavior:auto!important} }
</style>
<link rel="stylesheet" href="${STUDIO_ROOT}common.css${STUDIO_REVISION}">
<link rel="stylesheet" href="${STUDIO_ROOT}${encodeURIComponent(slug)}.css${STUDIO_REVISION}">
</head><body></body></html>`;
}

const htmlTags = new Set('article aside blockquote br button canvas div em fieldset figcaption figure footer h1 h2 h3 h4 header i img input label legend li main ol p picture section small span strong time ul video'.split(' '));
const svgTags = new Set('svg circle defs ellipse g image path line linearGradient radialGradient rect polygon polyline stop mask clipPath text tspan'.split(' '));
const attributes = new Set(('class id width height lang dir alt role tabindex loading decoding draggable fetchpriority aria-hidden datetime for placeholder value type min inputmode checked disabled required name loop muted playsinline preload ' +
  'viewBox preserveAspectRatio d cx cy r rx ry opacity stroke fill stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset fill-rule clip-rule fill-opacity stroke-opacity gradientUnits transform points offset stop-color stop-opacity x x1 x2 y y1 y2').split(' '));

function safeStyle(value: string) {
  // Only the exporter controls CSS. Keep fragments for inline SVG gradients.
  return !/\\|@import|image-set\(|expression\(/i.test(value) &&
    [...value.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)].every(([, url]) => localMedia(url) || /^#[\w-]+$/.test(url));
}

function fillCalendar(el: Element, date: Date) {
  const doc = el.ownerDocument;
  const month = date.getMonth(), year = date.getFullYear();
  const offset = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  for (let i = 0; i < offset; i++) el.appendChild(doc.createElement('div'));
  for (let day = 1; day <= days; day++) {
    const cell = doc.createElement('div');
    cell.className = 'relative flex justify-center items-center h-10 w-full';
    const value = doc.createElement('span');
    value.textContent = String(day);
    value.className = day === date.getDate()
      ? 'font-cinzel text-5xl md:text-7xl text-black absolute z-20 -translate-y-2 opacity-90 drop-shadow-sm'
      : 'text-black/40 text-[14px] font-light font-cormorant';
    if (day === date.getDate()) value.setAttribute('aria-label', 'Wedding day, ' + date.toLocaleDateString('en-US', { dateStyle: 'long' }));
    cell.append(value);
    el.append(cell);
  }
}

// The earlier public samples predate chapter markers. Match only a heading
// inside their original section, never wedding copy or a guest's notes.
export function sampleAttireSection(node: Scene, section?: Scene): Scene | undefined {
  if (node.attrs['data-chapter'] === 'dress') return node;
  if ((node.tag === 'h2' || node.tag === 'h3') && /^dress\s+code$/i.test(node.children.join('').trim())) return section;
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    const match = sampleAttireSection(child, node.tag === 'section' ? node : section);
    if (match) return match;
  }
}

// These films ship without poster attributes. Keep a local still available
// while loading and on devices that block playback or reduce motion.
const filmPosters = new Map([
  [STUDIO_ROOT + 'assets/2344ab774ec2c631592c18e5.webm', STUDIO_ROOT + 'posters/noisette.webp'],
  [STUDIO_ROOT + 'assets/5e89ade09569ba3ed0e79cf0.mp4', STUDIO_ROOT + 'posters/lago.webp'],
  [STUDIO_ROOT + 'assets/a8b74ad38f0aff7c561ad432.webm', STUDIO_ROOT + 'posters/rideau.webp'],
  [STUDIO_ROOT + 'assets/026873cf1805c1debf7ba899.mp4', STUDIO_ROOT + 'posters/lake.webp'],
]);

export function mountScene(doc: Document, scene: Scene, content: StudioBindings | null, sampleAttire?: Scene, staticFilms = false) {
  function build(node: Scene | string): Node | null {
    if (typeof node === 'string') return doc.createTextNode(node);
    if (node === sampleAttire) {
      const slot = doc.createElement('div');
      slot.dataset.studioAttireSlot = '';
      slot.setAttribute('aria-hidden', 'true');
      return slot;
    }
    // No captured links or submit handlers survive, even in a public sample.
    const poster = node.tag === 'video'
      ? (localMedia(node.attrs.poster) ? node.attrs.poster : filmPosters.get(node.attrs.src)) : undefined;
    const still = staticFilms && poster;
    const tag = still ? 'img' : node.tag === 'form' ? 'div' : node.tag === 'a' ? 'span' : node.tag;
    const svg = svgTags.has(tag);
    if (!svg && !htmlTags.has(tag)) return null;
    const el = svg ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag);
    const photoSlot = content && Object.hasOwn(node.attrs, 'data-photo');
    const venuePhoto = content && node.attrs['data-venue-photo'] ? content.venues[Number(node.attrs['data-venue-photo'])]?.photos[0] : null;
    for (const [name, value] of Object.entries(node.attrs)) {
      if (name === 'src' || name === 'poster' || (name === 'href' && tag === 'image')) {
        if (!still && !photoSlot && !venuePhoto && localMedia(value)) el.setAttribute(name, value);
      } else if (name === 'style') {
        if (safeStyle(value)) el.setAttribute(name, value);
      } else if (name === 'type') {
        if (tag === 'input' && /^(radio|text|number|checkbox|email)$/.test(value)) el.setAttribute(name, value);
      } else if (attributes.has(name) || /^(aria|data)-[a-z0-9-]+$/.test(name)) {
        if ((name === 'fill' || name === 'stroke') && !safeStyle(value)) continue;
        el.setAttribute(name, value);
      }
    }
    if (still) {
      el.setAttribute('src', still);
      el.setAttribute('alt', '');
    }
    if (content && (photoSlot || venuePhoto)) {
      const index = Number(node.attrs['data-photo']) || 0;
      const photo = venuePhoto || content.photos[index];
      if (tag === 'img') {
        if (!photo) return null;
        el.setAttribute('src', photo);
        el.setAttribute('alt', '');
      } else el.style.backgroundImage = photo ? `url(${JSON.stringify(photo)})` : 'none';
    }
    if (tag === 'button') el.setAttribute('type', 'button');
    if (tag !== 'button' && el.hasAttribute('data-action')) {
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
    }
    if (tag === 'input') el.setAttribute('autocomplete', 'off');
    if (tag === 'video') {
      const video = el as HTMLVideoElement;
      if (poster) video.poster = poster;
      video.muted = true;
      video.controls = false;
      video.playsInline = true;
      video.preload = 'metadata';
    }
    const calendar = content?.date && Object.hasOwn(node.attrs, 'data-calendar') ? content.date : null;
    for (const child of calendar ? node.children.slice(0, 7) : node.children) {
      const rendered = build(child);
      if (rendered) el.appendChild(rendered);
    }
    if (calendar) fillCalendar(el, calendar);
    return el;
  }

  const fragment = doc.createDocumentFragment();
  for (const child of scene.children) {
    const node = build(child);
    if (node) fragment.appendChild(node);
  }
  doc.documentElement.className = scene.attrs['data-html-class'] || '';
  doc.documentElement.toggleAttribute('data-personal', Boolean(content));
  doc.documentElement.toggleAttribute('data-no-photo', Boolean(content && !content.photos.length));
  delete doc.body.dataset.slideIndex;
  doc.body.className = scene.attrs['data-body-class'] || scene.attrs.class || '';
  doc.body.style.cssText = safeStyle(scene.attrs.style || '') ? scene.attrs.style || '' : '';
  doc.body.replaceChildren(fragment);
  doc.defaultView?.scrollTo(0, 0);
}
