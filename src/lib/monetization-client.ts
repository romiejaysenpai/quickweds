import { getCachedSession } from '@/lib/session-cache';
export async function trackUpgrade(eventType: 'upgrade_impression' | 'upgrade_cta_clicked' | 'premium_preview', input: { weddingId?: string; feature?: string; source?: string; scope?: string } = {}) {
    try {
        const { data } = await getCachedSession();
        if (!data.session) return;
        const campaign = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('campaign') : null;
        await fetch('/api/monetization/events', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ eventType, ...input, campaignId: campaign || undefined }), keepalive: true });
    } catch { /* Analytics must not interrupt planning or checkout. */ }
}
