import { normalizeExternalWebsiteUrl } from './url-safety';
import { BUDGET_SHARES } from './wedding-tools';

export function wholeNumber(value: string, min: number, max: number) {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : null;
}

export function splitWeddingBudget(total: number) {
  // Round the running total so no pesos are lost when categories have fractional shares.
  let cumulative = 0;
  let assigned = 0;
  return BUDGET_SHARES.map(({ category, percent }) => {
    cumulative += percent;
    const amount = Math.round(total * cumulative / 100) - assigned;
    assigned += amount;
    return { category, percent, amount };
  });
}

export function guestPlan(adults: number, children: number, companions: number, seats: number, capacity: number) {
  const guests = adults + children + companions;
  const tables = Math.ceil(guests / seats);
  const smallerTable = Math.floor(guests / tables);
  const largerCount = guests % tables;
  const groups = [
    { tables: largerCount, seats: smallerTable + 1 },
    { tables: tables - largerCount, seats: smallerTable },
  ].filter((group) => group.tables > 0);
  return { guests, tables, available: capacity - guests, groups };
}

export function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function daysUntil(date: Date, today: Date) {
  // Compare calendar dates at UTC midnight to avoid daylight-saving jumps.
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return (date.getTime() - start) / 86_400_000;
}

export function rsvpWording(language: 'English' | 'Tagalog', reminder: boolean, seats: number, deadline: Date | null) {
  const tagalog = language === 'Tagalog';
  const date = deadline?.toLocaleDateString(tagalog ? 'fil-PH' : 'en-PH', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  if (tagalog) {
    const intro = reminder
      ? 'Magandang araw po! Kinukumpirma na po namin ang bilang ng mga bisita sa aming kasal.'
      : 'Magandang araw po! Ikagagalak po naming makasama kayo sa aming kasal.';
    return `${intro} Naglaan po kami ng ${seats} ${seats === 1 ? 'upuan' : 'puwesto'} para sa inyo. Pakisabi po kung makakadalo kayo bago o sa ${date || '[petsa]'} gamit ang link na ito: [link]. Maraming salamat po!`;
  }
  const intro = reminder
    ? 'Hello! We’re finalizing our wedding guest count and wanted to check in.'
    : 'We’d love to celebrate our wedding with you!';
  return `${intro} We’ve reserved ${seats} ${seats === 1 ? 'seat' : 'seats'} for you. Please let us know by ${date || '[date]'} whether you can join us. You can reply here: [link]. Thank you!`;
}

function tagName(name: string) {
  return name.normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

export function weddingHashtags(first: string, second: string, year: string) {
  const a = tagName(first);
  const b = tagName(second);
  if (!a || !b || (year && !/^[1-9]\d{3}$/.test(year))) return [];
  return [
    `#${a}And${b}${year}`,
    `#${b}Weds${a}${year}`,
    `#Team${a}${b}${year}`,
    `#${a}${b}SayIDo${year}`,
    `#KasalNi${a}AtNi${b}${year}`,
  ];
}

export function weddingQrUrl(input: string) {
  const value = input.trim();
  if (!/^https:\/\/[^/]/i.test(value) || /[\\\s]/.test(value)) return null;
  const safe = normalizeExternalWebsiteUrl(value);
  // A short, normalized URL keeps the printed code legible even after percent encoding.
  return safe && safe.length <= 512 ? safe : null;
}

export const PALETTE_MOODS = {
  Garden: ['#4B634C', '#DFAAA3', '#FFF9EE'],
  Coastal: ['#254C6B', '#A6D6DA', '#F6F5EF'],
  Candlelight: ['#4D2338', '#CB984B', '#FFEEE0'],
} as const;

export function weddingPalette(raw: string, mood: keyof typeof PALETTE_MOODS) {
  const color = raw.toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(color)) return [];
  const [anchor, accent, base] = PALETTE_MOODS[mood];
  const blend = (other: string, weight: number) => '#' + [1, 3, 5].map((index) => {
    const from = parseInt(color.slice(index, index + 2), 16);
    const to = parseInt(other.slice(index, index + 2), 16);
    return Math.round(from + (to - from) * weight).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
  return [
    { role: 'Deep detail', hex: blend('#24191B', 0.8) },
    { role: 'Main color', hex: color },
    { role: 'Foliage', hex: blend(anchor, 0.8) },
    { role: 'Accent', hex: blend(accent, 0.9) },
    { role: 'Paper', hex: blend(base, 0.94) },
  ];
}

function clockLabel(minutes: number) {
  const day = Math.floor(minutes / 1440);
  const time = minutes - day * 1440;
  const hours = Math.floor(time / 60);
  const suffix = day === 0 ? '' : day < 0 ? ' (day before)' : ' (next day)';
  return `${hours % 12 || 12}:${String(time % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}${suffix}`;
}

export function weddingSchedule(start: string, duration: number, portraits: number, travel: number) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) return [];
  const [hour, minute] = start.split(':').map(Number);
  const ceremony = hour * 60 + minute;
  const reception = ceremony + duration + portraits + travel;
  const moments = [
    { label: 'Start getting ready', minutes: ceremony - 180 },
    { label: 'Guests arrive', minutes: ceremony - 30 },
    { label: 'Ceremony', minutes: ceremony },
    { label: 'Family portraits', minutes: ceremony + duration },
    ...(travel ? [{ label: 'Leave for reception', minutes: reception - travel }] : []),
    { label: 'Reception welcome', minutes: reception },
    { label: 'Meal', minutes: reception + 15 },
    { label: 'Toasts', minutes: reception + 75 },
    { label: 'First dance', minutes: reception + 90 },
    { label: 'Farewell', minutes: reception + 180 },
  ];
  return moments.map(({ label, minutes }) => ({ label, time: clockLabel(minutes) }));
}
