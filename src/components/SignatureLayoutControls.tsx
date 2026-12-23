'use client';

import type { CinematicInvitation } from '@/lib/cinematic-invitations';
import { signatureLayout } from '@/lib/signature-layout';

export type SignaturePreviewAction = {
  type: 'REPLAY_ENTRANCE' | 'SHOW_SIGNATURE_SECTIONS';
  styleId: string;
  compact: boolean;
};

type Props = {
  design: CinematicInvitation;
  notes: unknown;
  onLayout: (full: boolean) => void;
  onPreview: (action: SignaturePreviewAction) => void;
  toolbar?: boolean;
  legacy: boolean;
  announcementOnly: boolean;
};

export default function SignatureLayoutControls({ design, notes, onLayout, onPreview, toolbar, legacy, announcementOnly }: Props) {
  const { compact: shortStyle, short, sample } = signatureLayout(design, notes);
  const compact = shortStyle || announcementOnly;
  const preview = (type: SignaturePreviewAction['type']) => onPreview({ type, styleId: design.id, compact });
  return <div data-signature-layout={compact ? 'announcement' : 'full'} className={toolbar ? 'shrink-0 px-1 pb-2 lg:px-0 lg:pb-0' : 'mt-3 rounded-xl border border-primary/20 bg-neutral px-3 py-2'}>
    {(short || legacy) && <div role="group" aria-label="Wedding layout" className="grid grid-cols-2 gap-1 rounded-xl border border-primary/20 bg-white p-1 text-xs font-bold">
      {['Full invitation', 'Save the date'].map((label, i) => <button key={label} type="button" aria-pressed={compact === Boolean(i)}
        onClick={() => onLayout(i === 0)} className="min-h-11 rounded-lg px-1 text-foreground hover:bg-primary/10 aria-pressed:bg-[#88394e] aria-pressed:text-white">
        {label}
      </button>)}
    </div>}
    {(!toolbar || compact) && <p className={'mt-1 text-xs leading-5 text-text-secondary' + (toolbar ? ' lg:hidden' : '')}>
      {compact ? 'Announcement only. Choose Full invitation to include your schedule, photos and RSVP.' :
        'Full invitation with your wedding details and RSVP. Empty sections stay hidden.'}
    </p>}
    <div className="flex flex-wrap items-center justify-center gap-x-3 text-xs font-bold">
      {toolbar && compact && <span className="hidden text-[11px] font-medium text-text-secondary lg:inline">Announcement only</span>}
      <button type="button" onClick={() => preview('REPLAY_ENTRANCE')} className="min-h-11 text-foreground hover:underline">Opening Card</button>
      {!compact && <button type="button" onClick={() => preview('SHOW_SIGNATURE_SECTIONS')} className="min-h-11 text-[#88394e] underline underline-offset-4">View sections</button>}
      <a target="_blank" rel="noopener noreferrer" href={sample} className="inline-flex min-h-11 items-center text-[#88394e] hover:underline">Full sample ↗</a>
    </div>
  </div>;
}
