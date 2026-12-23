import { Check, ChevronsUp, Loader2 } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

type Props = {
    children: ReactNode;
    onSend: () => void;
    blocked?: string;
    sending?: boolean;
    roll?: boolean;
};

const threshold = 80;

// Only the grip takes over vertical gestures. Guests can scroll the rest of the preview.
export default function SwipePhoto({ children, onSend, blocked, sending, roll }: Props) {
    const start = useRef<{ id: number; x: number; y: number } | null>(null);
    const [lift, setLift] = useState<number | null>(null);
    const ready = lift !== null && lift >= threshold;
    const enabled = !blocked && !sending;

    function cancel() {
        start.current = null;
        setLift(null);
    }

    function begin(event: PointerEvent<HTMLDivElement>) {
        if (!enabled || !event.isPrimary || event.button !== 0 || start.current) return cancel();
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        setLift(0);
    }

    function track(event: PointerEvent<HTMLDivElement>) {
        const origin = start.current;
        if (!origin || origin.id !== event.pointerId) return;
        const distance = origin.y - event.clientY;
        const sideways = Math.abs(event.clientX - origin.x);
        if (!enabled || distance < -12 || sideways > Math.max(24, distance / 2)) return cancel();
        if (event.type === 'pointerup') {
            cancel();
            // A quick flick may end before React has painted the last move.
            if (distance >= threshold) onSend();
            return;
        }
        setLift(Math.min(104, Math.max(0, distance)));
    }

    return (
        <div className="relative isolate mx-auto w-full max-w-lg">
            <div className={`relative rounded-2xl border border-border bg-white p-1.5 shadow-md shadow-primary/10 motion-reduce:transform-none! ${lift === null ? 'transition-[transform,opacity] duration-200' : ''} ${sending ? 'pointer-events-none opacity-0' : ''}`}
                style={{ transform: sending ? 'translateY(-125px) scale(.8)' : `translateY(-${lift ?? 0}px)` }}>
                {children}
                <div
                    aria-hidden="true"
                    onPointerDown={begin}
                    onPointerMove={track}
                    onPointerUp={track}
                    onPointerCancel={cancel}
                    onLostPointerCapture={cancel}
                    className={`relative mx-auto -mt-5 flex min-h-12 w-fit max-w-full select-none items-center justify-center gap-2 rounded-full border-2 border-white px-4 py-2 text-center text-sm font-bold text-white shadow-md ${enabled ? 'cursor-grab touch-pinch-zoom active:cursor-grabbing' : ''} ${ready ? 'bg-emerald-800' : 'bg-foreground'}`}
                >
                    {blocked || (ready ? <><Check size={18} /> Release to send</> :
                        <><ChevronsUp size={20} className="shrink-0 text-rose-200" /> {roll ? 'Swipe up to add to roll' : 'Swipe up to send'}</>)}
                </div>
            </div>
            {sending && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 rounded-2xl bg-primary/5 text-sm font-semibold text-foreground">
                <Loader2 size={20} className="animate-spin text-primary" /> Sending photo…
            </div>}
            {lift !== null && <p aria-hidden="true" className="absolute inset-x-0 bottom-3 -z-10 text-center text-xs font-semibold text-text-secondary motion-reduce:hidden">
                {ready ? 'Slide back down to cancel' : 'Keep swiping up'}
            </p>}
        </div>
    );
}
