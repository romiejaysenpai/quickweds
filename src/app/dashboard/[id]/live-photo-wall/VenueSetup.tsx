import { useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, MonitorPlay, Share2 } from 'lucide-react';
import { isNativeAppShell } from '@/lib/capacitor';
import { copyToClipboard } from '@/lib/client-clipboard';
import { shareTextOrUrl } from '@/lib/native-actions';

export type ScreenPairing = { code: string; expiresAt: number };

type Props = {
    screenUrl: string;
    active: boolean;
    paired: boolean;
    pairing: ScreenPairing | null;
    busy: boolean;
    onNewCode: () => void;
};

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-sm font-bold hover:border-primary disabled:opacity-50';
const link = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4';

export default function VenueSetup({ screenUrl, active, paired, pairing, busy, onNewCode }: Props) {
    const [expanded, setExpanded] = useState(false);
    const [status, setStatus] = useState('');
    const [manual, setManual] = useState('');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    const nativeShare = isNativeAppShell() || !!navigator.share;
    const expires = pairing && new Date(pairing.expiresAt).toLocaleTimeString(undefined, {
        hour: 'numeric', minute: '2-digit', second: '2-digit',
    });
    const invite = pairing ? `${screenUrl}#pair=${pairing.code}` : '';
    const instructions = 'QuickWeds Live Photo Wall — Open this one-time link on the venue laptop, then choose full screen. No sign-in needed. The link expires five minutes after issue. Please keep it private.';

    function valid() {
        if (pairing && Date.now() < pairing.expiresAt && !busy) return true;
        setStatus('Generate a new pairing code to continue.');
        return false;
    }

    async function copy(value: string, message: string) {
        setManual('');
        try {
            if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
            else if (!await copyToClipboard(value)) throw new Error('Clipboard unavailable');
            setStatus(message);
        } catch {
            setManual(value);
            setStatus('Copy the selected text below manually.');
        }
    }

    async function share() {
        if (!valid()) return;
        setManual('');
        setStatus('');
        try {
            await shareTextOrUrl({ title: 'QuickWeds Live Photo Wall', text: instructions, url: invite });
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return;
            setStatus('Sharing is unavailable. Copy the pairing link and send it privately.');
        }
    }

    return (
        <>
            <h2 className="font-serif text-xl font-bold">Venue screen</h2>
            <p className="mt-2 text-sm leading-5 text-text-secondary">Connect a laptop to the projector or TV. No screen login needed.</p>
            {pairing && (
                <div className="mt-4 space-y-3">
                    <button type="button" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
                        disabled={busy} onClick={() => { if (valid()) window.open(invite, '_blank', 'noopener,noreferrer'); }}>
                        <MonitorPlay size={18} /> Present on this laptop
                    </button>
                    <p className="text-xs leading-5 text-text-secondary">Choose <strong>Extend</strong> in display settings to keep the dashboard private. Drag the new tab to the projector and go full screen.</p>
                    <button type="button" className={`${button} w-full`} disabled={busy} aria-expanded={expanded}
                        onClick={() => { setExpanded(!expanded); setManual(''); setStatus(''); }}>
                        <Share2 size={16} /> Share with coordinator <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} />
                    </button>
                    {expanded && (
                        <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-3">
                            <h3 className="text-sm font-bold">One-time pairing link</h3>
                            <p className="text-sm leading-5 text-text-secondary">Send privately. Open only on the venue laptop. The first device to open it connects automatically.</p>
                            {local && <p className="text-xs font-semibold text-amber-900">This local address only works on this computer. Use a hosted wall for another device.</p>}
                            <button type="button" disabled={busy} className={`${button} w-full`}
                                onClick={() => valid() && void copy(invite, 'Pairing link copied.')}>
                                <Copy size={15} /> Copy pairing link
                            </button>
                            {nativeShare ? (
                                <button type="button" disabled={busy} className={`${button} w-full`} onClick={() => void share()}>
                                    <Share2 size={16} className="shrink-0" /> Share via Messenger or WhatsApp
                                </button>
                            ) : (
                                <>
                                    <button type="button" disabled={busy} className={`${button} w-full`}
                                        onClick={() => valid() && void copy(instructions + '\n' + invite, 'Message copied. Paste it in a private chat.')}>
                                        <Copy size={15} /> Copy message
                                    </button>
                                    <p className="text-xs text-text-secondary">Paste the message into your coordinator’s chat.</p>
                                    <div className="flex flex-wrap justify-around gap-x-2">
                                        <a className={link} href="https://www.messenger.com/" target="_blank" rel="noopener noreferrer">Messenger <ExternalLink size={13} /></a>
                                        <a className={link} href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer">WhatsApp <ExternalLink size={13} /></a>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-xs font-semibold text-text-secondary">Pairing code</p>
                            <p className="select-all font-mono text-xl font-bold tracking-[0.14em]">{pairing.code}</p>
                        </div>
                        <button type="button" className={button} disabled={busy} onClick={() => valid() && void copy(pairing.code, 'Pairing code copied.')}>
                            <Copy size={15} /> Copy pairing code
                        </button>
                    </div>
                    <p className="text-xs leading-5 text-text-secondary">Use the code or link once within five minutes, by {expires}. A new code replaces both.</p>
                </div>
            )}
            {active && !pairing && (paired ? (
                <p className="mt-4 flex items-center gap-2 font-bold text-emerald-800"><Check size={16} /> Screen paired</p>
            ) : <p className="mt-4 text-sm">Generate a new code to present or share a pairing link.</p>)}
            {status && <p role="status" className="mt-3 text-sm font-semibold">{status}</p>}
            {manual && <textarea readOnly aria-label="Text to copy" className="mt-2 w-full rounded-xl border border-border p-2 text-sm" rows={3}
                value={manual} onFocus={event => event.currentTarget.select()} />}
            <div className="mt-4 border-t border-border pt-3">
                <p className="text-sm font-semibold">Screen link for manual pairing</p>
                <p className="mt-1 select-all break-all text-xs text-text-secondary">{screenUrl}</p>
                <div className="flex flex-wrap items-center gap-x-4">
                    <a href={screenUrl} target="_blank" rel="noopener noreferrer" className={link}>Open screen <ExternalLink size={14} /></a>
                    <button type="button" className={link} onClick={() => void copy(screenUrl, 'Screen link copied. Share the code separately.')}>
                        <Copy size={14} /> Copy screen link
                    </button>
                </div>
                {active && <button type="button" disabled={busy} className={`${button} mt-1`} onClick={onNewCode}>New pairing code</button>}
            </div>
        </>
    );
}
