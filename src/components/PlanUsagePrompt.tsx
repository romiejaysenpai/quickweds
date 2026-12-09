'use client';
import { useEffect, useState } from 'react';
import { usePlanConfig, usePlanStatus } from '@/hooks/usePlanConfig';
import UpgradeModal from '@/components/UpgradeModal';
import { trackUpgrade } from '@/lib/monetization-client';
export default function PlanUsagePrompt({ weddingId, feature = 'guests' }: { weddingId: string; feature?: 'guests' | 'photos' }) {
    const config = usePlanConfig();
    const status = usePlanStatus(weddingId);
    const [dismissed, setDismissed] = useState(false);
    const [open, setOpen] = useState(false);
    const key = feature === 'photos' ? 'guestPhotos' : 'plannedGuests';
    const used = status?.usage[key] || 0;
    const limit = status?.limits[key];
    const visible = Boolean(status && !status.hasPro && limit !== null && limit !== undefined && used >= limit * config.guestWarningRatio && !dismissed);
    useEffect(() => { void Promise.resolve().then(() => { try { const until = Number(localStorage.getItem(`qw-prompt:${weddingId}:${feature}`)); setDismissed(until > Date.now()); } catch {} }); }, [weddingId, feature]);
    useEffect(() => { if (visible) void trackUpgrade('upgrade_impression', { weddingId, feature, source: 'usage-notice' }); }, [visible, weddingId, feature]);
    if (!visible) return null;
    return <><div className="mb-4 flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-bold">{feature === 'photos' ? 'Keep collecting the moments you will love' : 'Make room for everyone you want to celebrate with'}</p><p className="mt-1 text-sm text-text-secondary">{used} / {limit} {feature === 'photos' ? 'guest photos' : 'planned guests'}. {feature === 'photos' ? 'Pro gives your guests more room to share.' : 'Explore expanded capacity and easier guest follow-up with Pro.'}</p></div><div className="flex shrink-0 gap-2"><button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-white" onClick={() => setOpen(true)}>Explore Pro</button><button aria-label="Dismiss upgrade suggestion" className="min-h-11 px-3 text-sm" onClick={() => { setDismissed(true); try { localStorage.setItem(`qw-prompt:${weddingId}:${feature}`, String(Date.now() + 7 * 86400000)); } catch {} }}>Later</button></div></div><UpgradeModal isOpen={open} onClose={() => setOpen(false)} weddingId={weddingId} feature={feature} title={feature === 'photos' ? 'More room for wedding memories' : 'Bring your whole guest list together'} description="Keep your wedding planning in one place with expanded capacity and thoughtful tools for the busy weeks ahead." /></>;
}
