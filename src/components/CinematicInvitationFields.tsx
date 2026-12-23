'use client';

import { CINEMATIC_INVITATIONS } from '@/lib/cinematic-invitations';
import { signatureLayout } from '@/lib/signature-layout';

type GuestNote = { question: string; answer: string };
type Props = { slug: string; notes: GuestNote[]; onChange: (name: string, value: string) => void; announcementOnly?: boolean };
const fieldClass = 'mt-1 min-h-11 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';

/** Uses the existing guest-information storage; couples edit labelled fields, never layout markup. */
export default function CinematicInvitationFields({ slug, notes, onChange, announcementOnly }: Props) {
  const family = slug.replace(/-save-the-date$/, '');
  const cinematic = CINEMATIC_INVITATIONS.find(design => design.slug === slug);
  const compact = cinematic?.renderer === 'istudio' ? announcementOnly || signatureLayout(cinematic, notes).compact : cinematic?.format === 'save-the-date';
  const capabilities = new Set(CINEMATIC_INVITATIONS.find(design => design.slug === slug)?.capabilities || ({ wisteria: ['menu', 'travel', 'venue', 'attire', 'gift'], amalfi: ['welcome-event', 'stay', 'venue', 'gift'], 'emerald-lace': ['photo', 'attire', 'venue', 'gift'] } as Record<string, string[]>)[family] || []);
  if (!compact) for (const feature of ['menu', 'travel', 'welcome-event', 'stay', 'venue', 'photo', 'attire', 'story', 'gift']) capabilities.add(feature);
  const value = (name: string) => notes.find(item => item.question.trim().toLowerCase() === name.toLowerCase())?.answer || '';
  const text = (name: string, label: string, multiline = false) => {
    const id = `cinematic-note-${name.toLowerCase().replaceAll(' ', '-')}`;
    return <div key={name}><label htmlFor={id} className="block text-sm font-semibold text-foreground">{label}</label>{multiline ? <textarea id={id} rows={3} value={value(name)} onChange={event => onChange(name, event.target.value)} className={fieldClass} /> : <input id={id} value={value(name)} onChange={event => onChange(name, event.target.value)} className={fieldClass} />}</div>;
  };
  const repeated = (name: string, label: string, columns: string[]) => {
    const rows = value(name).split('\n').filter(Boolean).map(line => line.split('|').map(part => part.trim()));
    const update = (next: string[][]) => onChange(name, next.map(row => row.join(' | ')).join('\n'));
    return <fieldset className="space-y-3 rounded-xl border border-border bg-neutral/40 p-3"><legend className="px-1 text-sm font-bold">{label}</legend>{rows.map((row, i) => <div key={i} className="space-y-2 rounded-lg border border-border bg-white p-3"><div className="grid gap-2 sm:grid-cols-2">{columns.map((column, j) => <label key={column} className="text-xs font-semibold">{column}<input type={column === 'Booking link' ? 'url' : 'text'} value={row[j] || ''} onChange={event => { const next = rows.map(item => [...item]); while (next[i].length < columns.length) next[i].push(''); next[i][j] = event.target.value.replace(/[|\n]/g, ' '); update(next); }} className={fieldClass} /></label>)}</div><button type="button" onClick={() => update(rows.filter((_, index) => index !== i))} className="min-h-11 text-xs font-semibold text-primary">Remove {label.toLowerCase()} item {i + 1}</button></div>)}<button type="button" onClick={() => update([...rows, columns.map(() => '')])} className="min-h-11 rounded-lg border border-primary/25 px-4 text-sm font-semibold text-primary">Add {label === 'Menu' ? 'course' : label === 'Accommodation' ? 'hotel' : label === 'Story moments' ? 'memory' : 'tradition'}</button></fieldset>;
  };
  return <details className="mt-4 rounded-xl border border-border bg-neutral/50 p-4">
    <summary className="cursor-pointer text-sm font-bold text-foreground">Invitation wording and guest details</summary>
    <p className="mt-2 text-xs leading-5 text-text-secondary">Empty optional sections stay hidden. Names, dates, photos, attire, gifts and replies use your wedding settings below.</p>
    <p className="mt-2 text-xs leading-5 text-text-secondary" data-invitation-capabilities>{compact ? 'This save-the-date shows names, date, location, your invitation and welcome messages, photos, contact and calendar. Full event details, attire, gifts and RSVP stay saved for a full invitation.' : cinematic ? 'All saved wedding details appear in the original frames or matching optional sections. Empty sections stay hidden. Cinematic cover artwork and frames keep their original shape; card, accent and monogram-shape presets apply to standard templates.' : 'Your messages and event information appear alongside your chosen artwork. Empty optional sections stay hidden. Other wedding settings use the builder sections below.'}</p>
    <div className="mt-4 space-y-4">
      {text('Invitation wording', 'Invitation message', true)}
      {text('Welcome message', 'Welcome message', true)}
      {!compact && <>{text('Venue note', 'About your venue', true)}
      {capabilities.has('menu') && repeated('Menu', 'Menu', ['Course', 'Dish', 'Note'])}
      {capabilities.has('travel') && text('Transport', 'Guest transport', true)}
      {capabilities.has('welcome-event') && <>
        <fieldset className="space-y-3 rounded-xl border border-border p-3"><legend className="px-1 text-sm font-bold">Welcome event</legend>{text('Welcome event', 'Event invitation', true)}{text('Welcome date', 'Date')}{text('Welcome venue', 'Venue')}{text('Welcome address', 'Address')}{text('Welcome time', 'Time')}</fieldset>
      </>}
      {capabilities.has('stay') && repeated('Accommodation', 'Accommodation', ['Hotel', 'Rate or note', 'Address', 'Booking link'])}
      {capabilities.has('venue') && text('Reception time', 'Reception time')}
      {capabilities.has('photo') && text('Photo captions', 'Photo captions, one per photo', true)}
      {capabilities.has('attire') && text('Attire guidance', 'Additional attire guidance', true)}
      {capabilities.has('story') && repeated('Story moments', 'Story moments', ['Year', 'Title', 'Memory'])}
      {family === 'something-blue' && repeated('Traditions', 'Traditions', ['Title', 'Memory'])}
      {capabilities.has('welcome-event') && text('Recovery day', 'Day-after gathering', true)}
      {['painted-sky', 'ivory-seal'].includes(family) && text('Drink choices', 'Drink choices, separated by commas')}
      {capabilities.has('gift') && text('Bank code', 'Bank BIC or SWIFT code')}
      {text('Gift note', 'Gift message', true)}</>}
    </div>
  </details>;
}
