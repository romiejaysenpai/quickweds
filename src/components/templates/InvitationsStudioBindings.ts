import type { Wedding } from '@/types/wedding';
import { invitationNotes } from '@/lib/invitation-content';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { buildSmartCalendarLinks, parseWeddingStartDateTime } from '../wedding/SmartCalendar';
import { formatWeddingDate, parseTimelineItems } from './shared';
import { invitationTokens, localMedia, type Scene } from './InvitationsStudioScene';

export function studioGalleryLayout(layout?: string) {
  if (layout === 'editorial' || layout === 'masonry') return 'bento';
  if (layout === 'film') return 'horizontal';
  return layout && ['bento', 'horizontal', 'vertical', 'grid'].includes(layout) ? layout : 'auto';
}

export function studioBindings(wedding: Wedding, gallery: string[], compact: boolean) {
  const safePhoto = (source?: string) => wedding.id === 'preview' && source?.startsWith('blob:') ? source : toSafeHttpUrl(source);
  const notes = invitationNotes(wedding);
  // Fixed artwork slots cannot preserve a chosen layout or captions. Reserve
  // those uploads for the shared gallery and still honor dedicated portraits.
  const memories = new Set(gallery.map(safePhoto));
  const portraits = [wedding.couple_photo, wedding.hero_image].map(safePhoto);
  const compose = studioGalleryLayout(wedding.gallery_layout) === 'auto' && !notes['photo captions'];
  const sources = compose ? [...portraits, ...memories] : portraits.filter(url => !memories.has(url));
  const photos = [...new Set(sources.filter((url): url is string => !!url))];
  const venues = getWeddingVenues(wedding).available.map(place => ({
    ...place, photos: place.photos.map(safePhoto).filter((url): url is string => !!url),
  }));
  const events = compact ? [] : parseTimelineItems(wedding.program_timeline).map(({ time, event }) => {
    const [title, ...details] = event.split('|').map(value => value.trim());
    const role = /reception|dinner|party|dance|cocktail/i.test(title) ? 'reception' : 'ceremony';
    const venue = venues.find(place => place.name && title.toLowerCase().includes(place.name.toLowerCase()))
      || venues.find(place => place.role === role) || venues[0];
    return { eventTime: time, eventTitle: title, eventDetail: details.join(' · '), directions: venue?.directions || '' };
  });
  const places = venues.map(place => ({
    placeLabel: place.label, placeName: place.name, placeAddress: place.address, placeTime: place.time, directions: place.directions,
  }));
  const tokens: Record<string, string> = {
    ...invitationTokens(wedding),
    invitation: notes['invitation wording']?.trim() || 'We invite you to celebrate our wedding.',
    welcome: notes['welcome message']?.trim() || 'We look forward to celebrating with you.',
    quote: wedding.quote?.trim() || '',
    deadline: formatWeddingDate(wedding.rsvp_deadline), directions: venues[0]?.directions || '',
  };
  const repeats: Record<string, Record<string, string>[]> = { venues: places, events };
  return {
    tokens, repeats, photos, events, venues, compact, branding: !wedding.hide_quickweds_branding,
    date: parseWeddingStartDateTime(wedding.wedding_date, wedding.wedding_time),
    calendar: buildSmartCalendarLinks(wedding)?.google,
  };
}

export type StudioBindings = ReturnType<typeof studioBindings>;

function canFillPhotos(node: Scene | string, count: number): boolean {
  if (typeof node === 'string') return true;
  if ('data-photo' in node.attrs && Number(node.attrs['data-photo']) >= count) return false;
  return node.children.every(child => canFillPhotos(child, count));
}

export function resolveStudioScene(scene: Scene, content: StudioBindings) {
  const chapters = new Set<string>();
  const fields = new Set<string>();
  const actions = new Set<string>();
  const photos = new Set<string>();
  const venuePhotos = new Set<string>();
  const conditions: Record<string, boolean> = {
    branding: content.branding, photos: !!content.photos.length, calendar: !!content.calendar,
    countdown: !!content.date && content.date.getTime() > Date.now(), events: !!content.events.length,
    venues: !!content.venues.length,
  };
  function bind(value: string, scope: Record<string, string>) {
    return value.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      fields.add(key);
      return Object.hasOwn(scope, key) ? scope[key] || '' : '';
    });
  }
  function expand(node: Scene | string, scope: Record<string, string>, index = 0): (Scene | string)[] {
    if (typeof node === 'string') return [bind(node, scope)];
    // The native AttireSection owns every group, including guests.
    if (node.attrs['data-chapter'] === 'dress') return [];
    const attrs = { ...node.attrs };
    const repeat = attrs['data-repeat'];
    if (repeat) {
      if (!Object.hasOwn(content.repeats, repeat)) return [];
      delete attrs['data-repeat'];
      return content.repeats[repeat].flatMap((row, i) => expand({ ...node, attrs: { ...attrs, 'data-row': repeat } }, { ...scope, ...row }, i));
    }
    const condition = attrs['data-if'];
    if (condition && !(Object.hasOwn(conditions, condition) ? conditions[condition] : Object.hasOwn(scope, condition) && scope[condition])) return [];
    // Keep complete compositions only. Unused images flow to the gallery.
    if (condition === 'photos' && !canFillPhotos(node, content.photos.length)) return [];
    if (content.compact && ['reply', 'timeline'].includes(attrs['data-chapter'])) return [];
    const action = attrs['data-action'];
    if (action === 'map' && !scope.directions || action === 'calendar' && !content.calendar || action === 'reply' && content.compact) return [];
    if (action === 'map') attrs['data-directions'] = scope.directions;
    if (action) actions.add(action);
    if (attrs['data-chapter']) chapters.add(attrs['data-chapter']);
    if (node.children.some(child => typeof child === 'string' && /\{\{(?:bride|groom|names)\}\}/.test(child))) attrs['data-couple'] = '';
    if (node.children.some(child => typeof child === 'string' && /\{\{(?:place\w+|event\w+|invitation|welcome|quote|address|venue|city)\}\}/.test(child))) attrs['data-live-text'] = '';
    for (const key of ['alt', 'aria-label', 'data-text']) if (attrs[key]) attrs[key] = bind(attrs[key], scope);
    if ('data-venue-photo' in attrs) {
      const photo = content.venues[index]?.photos[0];
      if (photo) {
        attrs['data-venue-photo'] = String(index);
        venuePhotos.add(photo);
      } else if ('data-photo' in attrs && !attrs.src) return [];
    } else if ('data-photo' in attrs) {
      const photo = content.photos[Number(attrs['data-photo']) || 0];
      if (photo) photos.add(photo);
    }
    if (attrs['data-event-art']) {
      const art = attrs['data-event-art'].split(',').map(path => path.trim()).filter(localMedia);
      if (art.length) attrs.src = art[Math.min(index, art.length - 1)];
    }
    if (attrs['data-row'] === 'events') attrs['data-event-index'] = String(index);
    if (attrs['data-row'] === 'venues') attrs['data-invitation-venue'] = content.venues[index].role;
    return [{ tag: node.tag, attrs, children: node.children.flatMap(child => expand(child, scope, index)) }];
  }
  return { scene: { ...scene, children: scene.children.flatMap(child => expand(child, content.tokens)) }, chapters, fields, actions, photos, venuePhotos };
}

export type ResolvedStudioScene = ReturnType<typeof resolveStudioScene>;
