import type { Wedding } from '@/types/wedding';
import { toSafeHttpUrl } from './url-safety';

export const CEREMONY_PHOTOS_NOTE = 'Ceremony photos';
export type VenueRole = 'ceremony' | 'reception';
export type WeddingVenue = {
  role: VenueRole; label: string; name: string; address: string; time: string;
  photos: string[]; directions: string; hasContent: boolean;
};

type GuestNote = { question: string; answer: string };
function notes(value: unknown): GuestNote[] {
  if (typeof value === 'string') { try { return notes(JSON.parse(value)); } catch { return []; } }
  return Array.isArray(value) ? value.filter((item): item is GuestNote => Boolean(item && typeof item.question === 'string' && typeof item.answer === 'string')) : [];
}
export function venueNoteRaw(value: unknown, question: string) {
  return notes(value).find(item => item.question.trim().toLowerCase() === question.toLowerCase())?.answer || '';
}
export function venueNote(value: unknown, question: string) {
  return venueNoteRaw(value, question).trim();
}
export function setVenueNote(value: unknown, question: string, answer: string): GuestNote[] {
  const items = notes(value), found = items.some(item => item.question.trim().toLowerCase() === question.toLowerCase());
  return found ? items.map(item => item.question.trim().toLowerCase() === question.toLowerCase() ? { ...item, answer } : item) : [...items, { question, answer }];
}
export function isVenueStorageNote(question: string) {
  return /^(ceremony photos|reception time)$/i.test(question.trim());
}
export function parseVenuePhotos(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((src): src is string => typeof src === 'string' && Boolean(src.trim())).map(src => src.trim());
  if (typeof value !== 'string' || !value.trim()) return [];
  try { return parseVenuePhotos(JSON.parse(value)); } catch { return value.trim().startsWith('[') ? [] : [value.trim()]; }
}

/** A date/time alone is not a venue. Never substitute reference names, images or locations. */
export function getWeddingVenues(wedding: Wedding) {
  const create = (role: VenueRole): WeddingVenue => {
    const reception = role === 'reception';
    const name = (reception ? wedding.reception_venue_name : wedding.venue_name)?.trim() || '';
    const address = (reception ? wedding.reception_venue_address : wedding.venue_address)?.trim() || '';
    const photos = parseVenuePhotos(reception ? wedding.reception_venue_photos : venueNote(wedding.faq_items, CEREMONY_PHOTOS_NOTE));
    const link = toSafeHttpUrl(reception ? wedding.reception_maps_link : wedding.maps_link) || '';
    const query = [name, address].filter(Boolean).join(', ');
    return { role, label: reception ? 'Reception' : 'Ceremony', name, address, photos,
      time: reception ? venueNote(wedding.faq_items, 'Reception time') : wedding.wedding_time?.trim() || '',
      directions: link || (query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : ''),
      hasContent: Boolean(name || address || link || photos.length),
    };
  };
  const ceremony = create('ceremony'), reception = create('reception');
  return { ceremony, reception, available: [ceremony, reception].filter(venue => venue.hasContent) };
}
