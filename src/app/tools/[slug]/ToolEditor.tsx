'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import CopyText from '@/components/resources/CopyText';
import SaveToolResult from '@/components/resources/SaveToolResult';
import { formatCurrencyAmount } from '@/lib/currency';
import type { WeddingToolSlug } from '@/lib/wedding-tools';
import {
  calendarDay, daysUntil, guestPlan, PALETTE_MOODS, rsvpWording, splitWeddingBudget,
  weddingHashtags, weddingPalette, weddingQrUrl, weddingSchedule, wholeNumber,
} from '@/lib/wedding-tools-logic';

const QrResult = dynamic(() => import('./QrResult'), {
  loading: () => <p role="status">Preparing your code…</p>,
});

type ToolProps = { slug: WeddingToolSlug; title: string };

const fieldStyle = 'mt-1.5 block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-[#bca3a8] bg-white px-3 py-2 text-base font-normal text-foreground focus:border-[#933f56] focus:outline-[#933f56]';

function Field({ label, onValue, ...input }: {
  label: string;
  onValue: (value: string) => void;
} & ComponentProps<'input'>) {
  return (
    <label className="block min-w-0 text-sm font-semibold">
      {label}
      <input {...input} autoComplete="off" className={fieldStyle} onChange={(e) => onValue(e.target.value)} />
    </label>
  );
}

function Choice<T extends string>({ label, value, options, onValue }: {
  label: string;
  value: T;
  options: readonly T[];
  onValue: (value: T) => void;
}) {
  return (
    <label className="block min-w-0 text-sm font-semibold">
      {label}
      <select className={fieldStyle} value={value} onChange={(e) => onValue(e.target.value as T)}>
        {options.map((item) => <option key={item}>{item}</option>)}
      </select>
    </label>
  );
}

function DownloadText({ slug, result }: { slug: string; result: string }) {
  const [failed, setFailed] = useState(false);

  function download() {
    try {
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([result], { type: 'text/plain;charset=utf-8' }));
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      link.download = `${slug}.txt`;
      link.href = url;
      link.click();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button type="button" onClick={download} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#933f56] hover:underline">
        <Download className="size-4" aria-hidden /> Download text
      </button>
      {failed && <p role="alert" className="text-sm">This browser blocked the download. Use Copy result instead.</p>}
    </>
  );
}

function ToolPanel({ slug, title, inputs, result, notice, children }: ToolProps & {
  inputs: ReactNode;
  result?: string;
  notice?: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid min-w-0 rounded-3xl border border-border bg-white shadow-[0_14px_45px_-30px_#933f5660] md:grid-cols-[0.88fr_1.12fr]">
      <section className="min-w-0 p-5 sm:p-8">
        <h2 className="sr-only mb-5 font-serif text-2xl font-bold sm:not-sr-only sm:mb-5">Your details</h2>
        <div className="grid min-w-0 gap-3 sm:gap-4">{inputs}</div>
        <p className="mt-3 text-xs leading-5 text-text-secondary sm:mt-5 sm:text-sm">Live results · No account needed</p>
        {notice && <p role="status" className="mt-3 text-sm font-medium leading-6 text-[#933f56]">{notice}</p>}
      </section>
      <section aria-label="Your result" className="min-w-0 rounded-b-3xl bg-[#fcf1f0] p-5 [overflow-wrap:anywhere] sm:p-8 md:rounded-l-none md:rounded-r-3xl">
        <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.16em] text-[#933f56]">Your result</h2>
        <div aria-live="polite" aria-atomic="true">
          {notice ? <p className="text-text-secondary">Complete the details to see your result.</p> : children}
        </div>
        {result && !notice && (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 border-t border-[#933f56]/20 py-2">
              <CopyText text={result} label="Copy result" />
              <DownloadText slug={slug} result={result} />
            </div>
            <SaveToolResult tool={slug} title={title} result={result} />
          </>
        )}
      </section>
    </div>
  );
}

function plural(value: number, noun: string) {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}

function pesos(amount: number) {
  return formatCurrencyAmount(amount, 'PHP');
}

function Budget(props: ToolProps) {
  const [total, setTotal] = useState('300000');
  const [count, setCount] = useState('100');
  const budget = wholeNumber(total, 1, 999_999_999);
  const guests = wholeNumber(count, 1, 10_000);
  const inputs = (
    <>
      <Field label="Budget in pesos (PHP)" inputMode="numeric" value={total} onValue={setTotal} aria-invalid={!budget} />
      <Field label="Guest count" inputMode="numeric" value={count} onValue={setCount} aria-invalid={!guests} />
      <p className="text-sm leading-6 text-text-secondary">Enter whole pesos without commas. Adjust these sample amounts after collecting supplier quotes.</p>
    </>
  );
  if (!budget || !guests) {
    return <ToolPanel {...props} inputs={inputs} notice={!budget ? 'Enter a whole peso amount from 1 to 999,999,999.' : 'Enter a whole guest count from 1 to 10,000.'} />;
  }
  const items = splitWeddingBudget(budget);
  const perGuest = formatCurrencyAmount(budget / guests, 'PHP', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const result = [
    `${pesos(budget)} for ${plural(guests, 'guest')} · ${perGuest} per guest`,
    ...items.map(({ category, percent, amount }) => `${category} (${percent}%) · ${pesos(amount)}`),
  ].join('\n');
  return (
    <ToolPanel {...props} inputs={inputs} result={result}>
      <p className="font-serif text-4xl font-bold">{pesos(budget)}</p>
      <p className="mt-1 text-sm text-text-secondary">{perGuest} per guest across the whole wedding</p>
      <dl className="mt-5 divide-y divide-[#933f56]/15 text-sm">
        {items.map(({ category, percent, amount }) => (
          <div key={category} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5">
            <dt>{category} <span className="text-text-secondary">· {percent}%</span></dt>
            <dd className="font-bold tabular-nums">{pesos(amount)}</dd>
          </div>
        ))}
      </dl>
    </ToolPanel>
  );
}

function GuestList(props: ToolProps) {
  const [adults, setAdults] = useState('85');
  const [children, setChildren] = useState('10');
  const [extra, setExtra] = useState('5');
  const [seats, setSeats] = useState('10');
  const [capacity, setCapacity] = useState('120');
  const a = wholeNumber(adults, 1, 10_000);
  const c = wholeNumber(children, 0, 10_000);
  const x = wholeNumber(extra, 0, 10_000);
  const size = wholeNumber(seats, 1, 100);
  const limit = wholeNumber(capacity, 1, 10_000);
  const inputs = (
    <>
      <Field label="Adults including the couple" inputMode="numeric" value={adults} onValue={setAdults} aria-invalid={!a} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Children" inputMode="numeric" value={children} onValue={setChildren} aria-invalid={c === null} />
        <Field label="Extra plus-ones" inputMode="numeric" value={extra} onValue={setExtra} aria-invalid={x === null} />
        <Field label="Seats per table" inputMode="numeric" value={seats} onValue={setSeats} aria-invalid={!size} />
        <Field label="Venue capacity" inputMode="numeric" value={capacity} onValue={setCapacity} aria-invalid={!limit} />
      </div>
    </>
  );
  if (!a || c === null || x === null || !size || !limit || a + c + x > 10_000) {
    const notice = !size ? 'Choose 1 to 100 seats per table.' : !limit ? 'Enter a venue capacity from 1 to 10,000.' :
      'Use whole counts with at least one adult and up to 10,000 guests in total. Use zero for empty groups.';
    return <ToolPanel {...props} inputs={inputs} notice={notice} />;
  }
  const { guests, tables, available, groups } = guestPlan(a, c, x, size, limit);
  const summary = `${plural(guests, 'guest')} · ${plural(tables, 'table')}`;
  const layout = groups.map((g) => `${plural(g.tables, 'table')} of ${g.seats}`).join(' and ');
  const room = available < 0 ? `Over capacity by ${plural(-available, 'seat')}` : `${plural(available, 'seat')} left in the venue`;
  return (
    <ToolPanel {...props} inputs={inputs} result={`${summary}\n${a} adults, ${c} children, ${x} additional guests\n${layout}\n${room} (capacity ${limit})`}>
      <p className="font-serif text-3xl font-bold">{summary}</p>
      <p className="mt-4">Try {layout}.</p>
      <p className="mt-3 font-semibold text-[#933f56]">{room}</p>
    </ToolPanel>
  );
}

function Rsvp(props: ToolProps) {
  const [language, setLanguage] = useState<'English' | 'Tagalog'>('English');
  const [kind, setKind] = useState<'Invitation' | 'Reminder'>('Invitation');
  const [seats, setSeats] = useState('2');
  const [deadline, setDeadline] = useState('');
  const count = wholeNumber(seats, 1, 100);
  const date = calendarDay(deadline);
  const notice = !count ? 'Choose a whole number from 1 to 100 seats.' : deadline && !date ? 'Choose a valid reply date.' : '';
  const result = count ? rsvpWording(language, kind === 'Reminder', count, date) : '';
  const inputs = (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Choice label="Language" options={['English', 'Tagalog'] as const} value={language} onValue={setLanguage} />
        <Choice label="Message" options={['Invitation', 'Reminder'] as const} value={kind} onValue={setKind} />
      </div>
      <Field label="Reserved seats" inputMode="numeric" value={seats} onValue={setSeats} aria-invalid={!count} />
      <Field label="Reply date (optional)" type="date" max="9999-12-31" value={deadline} onValue={setDeadline} />
      <p className="text-sm leading-6 text-text-secondary">Replace the bracketed details with your reply date and RSVP link before sending.</p>
    </>
  );
  return (
    <ToolPanel {...props} inputs={inputs} result={result} notice={notice}>
      <blockquote lang={language === 'Tagalog' ? 'tl' : 'en'} className="font-serif text-xl leading-relaxed">{result}</blockquote>
    </ToolPanel>
  );
}

function Hashtags(props: ToolProps) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [year, setYear] = useState('');
  const tags = weddingHashtags(first, second, year);
  const inputs = (
    <>
      <Field label="First name or nickname" value={first} onValue={setFirst} placeholder="Mia" maxLength={30} />
      <Field label="Partner’s name or nickname" value={second} onValue={setSecond} placeholder="Leo" maxLength={30} />
      <Field label="Wedding year (optional)" inputMode="numeric" value={year} onValue={setYear} placeholder="2028" maxLength={4} />
    </>
  );
  const notice = tags.length ? '' : year && !/^[1-9]\d{3}$/.test(year)
    ? 'Enter a four-digit year or leave the year blank.' : 'Enter two names containing letters or numbers.';
  return (
    <ToolPanel {...props} inputs={inputs} notice={notice} result={tags.join('\n')}>
      <ul className="grid gap-3 text-lg font-bold">{tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>
    </ToolPanel>
  );
}

function Countdown(props: ToolProps) {
  const [value, setValue] = useState('');
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    if (!value) return;
    const interval = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, [value]);
  const date = calendarDay(value);
  const days = date && today ? daysUntil(date, today) : null;
  const inputs = (
    <Field label="Wedding date" type="date" max="9999-12-31" value={value}
      onValue={(next) => { setValue(next); setToday(new Date()); }} aria-invalid={days !== null && days < 0} />
  );
  if (!date || days === null || days < 0) {
    return <ToolPanel {...props} inputs={inputs} notice="Choose today or a future wedding date." />;
  }
  const heading = days === 0 ? 'Today is the day!' : `${plural(days, 'day')} to go`;
  const weeks = `${plural(Math.floor(days / 7), 'week')} and ${plural(days % 7, 'day')}`;
  const label = date.toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  return (
    <ToolPanel {...props} inputs={inputs} result={`${heading} · ${label}\n${weeks}`}>
      <p className="font-serif text-4xl font-bold">{heading}</p>
      <p className="mt-3">{weeks}</p>
      <p className="mt-2 text-sm text-text-secondary">{label}</p>
    </ToolPanel>
  );
}

function QrCode(props: ToolProps) {
  const [raw, setRaw] = useState('');
  const url = weddingQrUrl(raw);
  const inputs = (
    <>
      <Field label="Public wedding link" value={raw} type="url" placeholder="https://example.com/our-wedding"
        onValue={setRaw} aria-invalid={!!raw && !url} spellCheck={false} autoCapitalize="none" />
      <p className="text-sm leading-6 text-text-secondary">
        Anyone who scans the code can see the address. Use a public link and keep private guest or admin links off printed signs.
      </p>
    </>
  );
  return (
    <ToolPanel {...props} inputs={inputs} notice={url ? '' : 'Paste a complete https:// address of up to 512 encoded characters.'}>
      {url && <QrResult url={url} key={url} />}
    </ToolPanel>
  );
}

function Palette(props: ToolProps) {
  const [color, setColor] = useState('#A65C69');
  const [mood, setMood] = useState<keyof typeof PALETTE_MOODS>('Garden');
  const swatches = weddingPalette(color, mood);
  const inputs = (
    <>
      <div className="grid grid-cols-[5rem_1fr] gap-3">
        <Field label="Pick" type="color" value={swatches.length ? color : '#a65c69'} onValue={setColor} />
        <Field label="Main hex color" value={color} onValue={setColor} spellCheck={false} aria-invalid={!swatches.length} />
      </div>
      <Choice label="Mood" value={mood} options={Object.keys(PALETTE_MOODS) as (keyof typeof PALETTE_MOODS)[]} onValue={setMood} />
    </>
  );
  const result = [mood, ...swatches.map(({ role, hex }) => `${role} · ${hex}`)].join('\n');
  return (
    <ToolPanel {...props} inputs={inputs} result={result} notice={swatches.length ? '' : 'Use a six-digit hex color such as #A65C69.'}>
      <div aria-hidden className="mb-4 flex h-24 overflow-hidden rounded-2xl border border-border">
        {swatches.map(({ role, hex }) => <span key={role} className="flex-1" style={{ backgroundColor: hex }} />)}
      </div>
      <dl className="grid gap-2">
        {swatches.map(({ role, hex }) => (
          <div key={role} className="flex items-center justify-between gap-2 text-sm">
            <dt className="flex items-center gap-2">
              <span aria-hidden className="size-5 rounded-full border border-black/10" style={{ backgroundColor: hex }} />
              {role}
            </dt>
            <dd className="font-mono font-semibold">{hex}</dd>
          </div>
        ))}
      </dl>
    </ToolPanel>
  );
}

function Timeline(props: ToolProps) {
  const [start, setStart] = useState('15:00');
  const [duration, setDuration] = useState('60');
  const [photo, setPhoto] = useState('30');
  const [drive, setDrive] = useState('30');
  const ceremony = wholeNumber(duration, 1, 240);
  const portraits = wholeNumber(photo, 1, 240);
  const travel = wholeNumber(drive, 0, 240);
  const schedule = ceremony && portraits && travel !== null ? weddingSchedule(start, ceremony, portraits, travel) : [];
  const inputs = (
    <>
      <Field label="Ceremony start" type="time" value={start} onValue={setStart} aria-invalid={!start} />
      <Field label="Ceremony length (minutes)" inputMode="numeric" value={duration} onValue={setDuration} aria-invalid={!ceremony} />
      <Field label="Family portraits (minutes)" inputMode="numeric" value={photo} onValue={setPhoto} aria-invalid={!portraits} />
      <Field label="Travel to reception (minutes)" inputMode="numeric" value={drive} onValue={setDrive} aria-invalid={travel === null} />
    </>
  );
  const notice = schedule.length ? '' : !start ? 'Choose your ceremony start time.' :
    'Use whole minutes from 1 to 240. Travel can be zero for a single venue.';
  const result = schedule.map(({ label, time }) => `${time} · ${label}`).join('\n');
  return (
    <ToolPanel {...props} inputs={inputs} result={result} notice={notice}>
      <ol className="grid gap-3 text-sm">
        {schedule.map(({ label, time }) => (
          <li key={label} className="grid grid-cols-[7rem_1fr] gap-3">
            <span className="font-bold tabular-nums text-[#933f56]">{time}</span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
    </ToolPanel>
  );
}

const editors = {
  'wedding-budget-calculator': Budget,
  'guest-list-calculator': GuestList,
  'rsvp-wording-generator': Rsvp,
  'wedding-hashtag-generator': Hashtags,
  'wedding-countdown': Countdown,
  'wedding-qr-code-generator': QrCode,
  'wedding-color-palette': Palette,
  'wedding-timeline-generator': Timeline,
} satisfies Record<WeddingToolSlug, typeof Budget>;

export default function ToolEditor(props: ToolProps) {
  const Editor = editors[props.slug];
  return <Editor {...props} />;
}
