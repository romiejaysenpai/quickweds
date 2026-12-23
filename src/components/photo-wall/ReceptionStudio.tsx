import { useEffect, useState } from 'react';
import { Camera, CalendarDays, Heart, Images, Megaphone, MessageCircleHeart, Mic, Music, PartyPopper, ScanLine, Sparkles, Timer, Trophy, Users, Utensils, Wine } from 'lucide-react';
import WallFrame from '@/app/live-photo-wall/WallFrame';
import { durations, qrLabels, screenPath, screenPreset, screens, type ReceptionQR, type SavedScreen, type ScreenDisplay, type ScreenDraft, type ScreenKind, type Wish } from '@/lib/reception-screen';
import type { WallDesign, WallWebsite } from '@/lib/photo-wall';

const icons = {
    group: Images, dinner: Utensils,
    welcome: Heart, seats: Users, photos: Camera, wishes: MessageCircleHeart, program: CalendarDays,
    notice: Megaphone, table: ScanLine, hunt: Trophy, shoe: PartyPopper, trivia: Mic, toast: Wine, dance: Music, thanks: Sparkles,
};
const groups: [string, ScreenKind[]][] = [
    ['Guest essentials', ['welcome', 'seats', 'photos', 'wishes', 'program', 'notice']],
    ['Games & celebrations', ['table', 'hunt', 'shoe', 'trivia', 'group', 'dinner', 'toast', 'dance', 'thanks']],
];
const input = 'mt-1.5 min-h-11 w-full rounded-xl border border-border bg-white px-3 py-2 text-base font-normal text-foreground';
const button = 'min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-bold disabled:opacity-50';
type Entry = Wish & { id: string };
const samples: Entry[] = [
    { id: '1', guest_name: 'Lola Rosa', message: 'May your home always be full of music and good food.' },
    { id: '2', guest_name: 'Andrea', message: 'Here’s to a lifetime of laughing together like you did tonight!' },
];
type Props = {
    design?: WallDesign;
    website?: WallWebsite | null;
    current?: SavedScreen | null;
    weddingId?: string;
    title: string;
    uploadCode?: string | null;
    seatToken?: string | null;
    wishesEnabled?: boolean;
    busy?: boolean;
    paired?: boolean;
    paused?: boolean;
    onShow: (screen: ScreenDraft) => void;
    onPreview?: (screen: ScreenDisplay) => void;
};

export function demoScreen(draft: ScreenDraft, start = false): ScreenDisplay {
    return {
        ...draft, endsAt: start && draft.seconds ? new Date(Date.now() + draft.seconds * 1000).toISOString() : null,
        path: draft.qr === 'none' ? null : '/live-photo-wall',
        wishes: samples.filter(entry => draft.wishIds.includes(entry.id)),
    };
}

export default function ReceptionStudio({ current, weddingId, design, website, title, uploadCode, seatToken,
    wishesEnabled = true, busy, paired, paused, onShow, onPreview }: Props) {
    const [draft, setDraft] = useState<ScreenDraft>(() => {
        if (!current) return screenPreset('welcome');
        const { kind, title, message, qr, seconds, wishIds } = current;
        return { kind, title, message, qr, seconds, wishIds };
    });
    const [entries, setEntries] = useState<Entry[]>(onPreview ? samples : []);
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(!!weddingId && current?.kind === 'wishes' && wishesEnabled);
    const [feedback, setFeedback] = useState('');

    function change(next: ScreenDraft) {
        if (next.kind === 'wishes' && draft.kind !== 'wishes' && weddingId && wishesEnabled) setLoading(true);
        setDraft(next);
        onPreview?.(demoScreen(next));
    }

    useEffect(() => {
        if (!weddingId || draft.kind !== 'wishes' || !wishesEnabled) return;
        const controller = new AbortController();
        async function loadWishes(id: string) {
            try {
                const response = await fetch('/api/public/guest-book?weddingId=' + encodeURIComponent(id) + '&limit=100',
                    { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
                const data = await response.json();
                if (!response.ok || data.disabled || !Array.isArray(data.entries)) throw new Error();
                if (controller.signal.aborted) return;
                // Match PostgreSQL left() by counting Unicode code points, including emoji.
                setEntries(data.entries.map((entry: Entry) => ({
                    id: String(entry.id), guest_name: Array.from(entry.guest_name).slice(0, 36).join(''),
                    message: Array.from(entry.message).slice(0, 160).join(''),
                })));
                setFeedback(data.entries.length ? 'Showing up to 100 recent wishes.' : 'Waiting for the first wish.');
            } catch {
                if (controller.signal.aborted) return;
                setEntries([]);
                setFeedback('Could not load wishes. Check the guest book and try again.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        void loadWishes(weddingId);
        return () => controller.abort();
    }, [draft.kind, refresh, weddingId, wishesEnabled]);

    const path = screenPath(draft.qr, weddingId || '', uploadCode, seatToken);
    const unavailable = !onPreview && draft.qr !== 'none' && (!path || (draft.qr === 'wishes' && !wishesEnabled));
    const invalid = !draft.title.trim() || draft.message.trim().split('\n').length > 5;
    const wishes = wishesEnabled ? draft.wishIds.flatMap(id => entries.find(entry => entry.id === id) ?? []) : [];
    const missing = wishes.length < draft.wishIds.length;
    const preview = { ...draft, path: unavailable ? null : path, endsAt: null, wishes };
    return (
        <div className={onPreview ? '' : 'grid items-start gap-5 lg:grid-cols-2'}>
            <div className="min-w-0 space-y-4 lg:sticky lg:top-32">
                {!onPreview && <div className="relative aspect-video overflow-hidden rounded-2xl">
                    <WallFrame title={title} design={design} website={website} images={[]} screen={preview} />
                </div>}
                {groups.map(([group, items]) => (
                    <fieldset key={group}>
                        <legend className="mb-2 text-sm font-bold">{group}</legend>
                        <div className="grid grid-cols-3 gap-2">
                            {items.map(kind => {
                                const Icon = icons[kind];
                                return <button key={kind} type="button" aria-pressed={draft.kind === kind}
                                    className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-white px-1 py-2 text-xs font-semibold hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10"
                                    onClick={() => change(screenPreset(kind))}>
                                    <Icon size={18} className="text-primary" />{screens[kind][0]}
                                </button>;
                            })}
                        </div>
                    </fieldset>
                ))}
            </div>
            <div className={`min-w-0 space-y-4 text-sm ${onPreview ? 'mt-5' : ''}`}>
                <label className="block font-bold">Screen title
                    <input className={input} maxLength={54} value={draft.title} onChange={e => change({ ...draft, title: e.target.value })} />
                </label>
                <label className="block font-bold">Message or game instructions
                    <textarea rows={4} className={input} maxLength={180} value={draft.message} onChange={e => change({ ...draft, message: e.target.value })} />
                    <span className="text-xs font-normal text-text-secondary">Up to 5 lines · {draft.message.length}/180</span>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="min-w-0 font-bold">Guest QR
                        <select className={input} value={draft.qr} onChange={e => change({ ...draft, qr: e.target.value as ReceptionQR })}>
                            {Object.entries(qrLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                    <label className="min-w-0 font-bold"><Timer className="mr-1 inline" size={15} />Countdown
                        <select className={input} value={draft.seconds} onChange={e => change({ ...draft, seconds: Number(e.target.value) as ScreenDraft['seconds'] })}>
                            {durations.map(n => <option key={n} value={n}>{n ? n / 60 + ' min' : 'Off'}</option>)}
                        </select>
                    </label>
                </div>
                {draft.kind === 'wishes' && (
                    <div className="space-y-2 rounded-2xl border border-border bg-neutral p-3">
                        <h4 className="font-bold">Wishes on screen · {draft.wishIds.length}/6</h4>
                        <p className="text-xs leading-5">Pick public notes you have permission to show. The first 160 characters of each wish rotate every 8 seconds in place of your message.</p>
                        <div className="flex flex-wrap gap-2">
                            {!onPreview && <button type="button" disabled={loading || !wishesEnabled} className={button}
                                onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>
                                {loading ? 'Loading…' : 'Refresh wishes'}
                            </button>}
                            {draft.wishIds.length > 0 && <button type="button" className={button} onClick={() => change({ ...draft, wishIds: [] })}>Clear picks</button>}
                        </div>
                        {!loading && feedback && wishesEnabled && <p role="status" className="text-xs">{feedback}</p>}
                        {missing && (!loading || !wishesEnabled) && <p role="alert" className="text-xs">Some picks are unavailable. Refresh or clear your picks.</p>}
                        <div className="max-h-60 space-y-1 overflow-y-auto">
                            {wishesEnabled && entries.map(entry => {
                                const checked = draft.wishIds.includes(entry.id);
                                return <label key={entry.id} className="flex min-h-11 items-start gap-2 rounded-xl bg-white p-2">
                                    <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" checked={checked}
                                        disabled={!checked && draft.wishIds.length >= 6} onChange={() => change({ ...draft, wishIds: checked
                                            ? draft.wishIds.filter(id => id !== entry.id) : [...draft.wishIds, entry.id] })} />
                                    <span className="wrap-anywhere"><b>{entry.guest_name}</b> {entry.message}</span>
                                </label>;
                            })}
                        </div>
                    </div>
                )}
                {unavailable && <p role="alert" className="text-error-text">This QR is unavailable. {draft.qr === 'photos' ? 'Enable uploads and create an active photo code.' : 'Check Wedding Day settings or choose a different QR.'}</p>}
                {invalid && <p role="alert" className="text-error-text">Add a title and keep the message to five lines.</p>}
                {onPreview ? <p className="text-xs leading-5 text-text-secondary">Demo QR codes open this rehearsal. Use a paired screen for real guest links.</p> :
                    <p className="text-xs leading-5 text-text-secondary">{paused ? 'Resume the wall to display changes.' : !paired ? 'Pair a screen to display your selection.' : 'This replaces the current display until you switch back.'}
                        {draft.qr === 'photos' && ' Everyone who scans can use the photo sharing code.'}
                        {draft.seconds > 0 && ' The timer keeps running through pauses. It does not close uploads.'}</p>}
                <button type="button" className={`${button} w-full bg-foreground text-white`}
                    disabled={busy || invalid || unavailable || missing || (!onPreview && draft.seconds > 0 && (!paired || paused))}
                    onClick={() => onShow(draft)}>
                    {onPreview ? 'Play screen preview' : 'Display reception screen'}
                </button>
            </div>
        </div>
    );
}
