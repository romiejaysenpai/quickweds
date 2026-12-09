'use client';
import { useState } from 'react';
import { usePlanStatus } from '@/hooks/usePlanConfig';
import { getCachedSession } from '@/lib/session-cache';
import UpgradeModal from '@/components/UpgradeModal';
export default function BrandingControl({ weddingId }: { weddingId?: string }) {
    const plan = usePlanStatus(weddingId || '');
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    async function save(hide: boolean) {
        if (!plan?.hasPro && !plan?.premiumFeatures) { setOpen(true); return; }
        setBusy(true);
        try {
            const { data } = await getCachedSession();
            const response = await fetch('/api/builder/branding', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, body: JSON.stringify({ weddingId, hide }) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            setMessage(hide ? 'QuickWeds branding removed from your published website.' : 'QuickWeds branding restored.');
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save branding.'); }
        finally { setBusy(false); }
    }
    return <div className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-4"><p className="font-bold">Make the finishing touch yours</p><p className="mt-1 text-sm text-text-secondary">Pro removes the QuickWeds footer credit from your wedding website.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => weddingId ? void save(true) : setOpen(true)} className="min-h-11 rounded-xl border border-primary/30 bg-white px-4 text-sm font-bold text-primary">Remove QuickWeds branding</button>{plan?.hasPro && <button type="button" disabled={busy} onClick={() => void save(false)} className="min-h-11 px-4 text-sm">Restore credit</button>}</div><p role="status" className="mt-2 text-xs">{message}{!weddingId && ' Publish your site first to save its branding preference.'}</p><UpgradeModal weddingId={weddingId} scope={weddingId ? 'wedding' : 'account'} isOpen={open} onClose={() => setOpen(false)} feature="branding" title="Put your wedding at the heart of every detail" description="Remove the QuickWeds footer credit with Pro. Your site keeps its wedding signature, names and details." features={['Remove QuickWeds branding','Publish any wedding template','Expanded guest, seating and photo capacity']} /></div>;
}
