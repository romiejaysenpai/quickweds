'use client';
import { useEffect, useState } from 'react';
import { getCachedSession } from '@/lib/session-cache';
import { DEFAULT_MONETIZATION, type MonetizationConfig } from '@/lib/monetization';
import { TEMPLATES } from '@/lib/template-catalog';

type Report = { windowStart?: string; cohort?: string; counts?: Record<string, number>; eligibleFreeAccounts?: number; convertedAccounts?: number; conversionRate?: number; bySource?: Array<{ source: string; purchases: number }> };
export default function MonetizationSettings() {
    const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION);
    const [version, setVersion] = useState(0);
    const [report, setReport] = useState<Report | null>(null);
    const [message, setMessage] = useState('Loading settings…');
    const [busy, setBusy] = useState(false);
    const [pricingApproved, setPricingApproved] = useState(false);
    async function request(method = 'GET', body?: unknown) {
        const { data } = await getCachedSession();
        const response = await fetch('/api/admin/monetization', { method, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error); return result;
    }
    useEffect(() => { let active = true; void request().then(result => { if (!active) return; setConfig(result.config); setVersion(result.version); setReport(result.report); setMessage(result.persisted ? '' : 'Apply the reviewed database migration before saving settings.'); }).catch(error => { if (active) setMessage(error.message); }); return () => { active = false; }; }, []);
    async function save() {
        setBusy(true);
        try { await request('PUT', { config, version }); const result = await request(); setConfig(result.config); setVersion(result.version); setMessage('Settings saved.'); setPricingApproved(false); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save.'); }
        finally { setBusy(false); }
    }
    const field = 'min-h-11 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm';
    return <section className="space-y-6 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-6">
        <div><h2 className="font-serif text-2xl font-bold">Plans, pricing & campaigns</h2><p className="mt-2 text-sm text-text-secondary">Free websites stay publishable. Existing wedding data and purchased access are preserved.</p></div>
        <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-3 font-bold">Free allowances</legend>{Object.entries(config.free).map(([key, value]) => <label key={key} className="text-xs font-semibold">{key.replace(/([A-Z])/g, ' $1')}<input className={field} type="number" min={1} max={100000} value={value} onChange={event => setConfig({ ...config, free: { ...config.free, [key]: Number(event.target.value) } })} /></label>)}</fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-3 font-bold">Pro capacity</legend>{Object.entries(config.pro).map(([key, value]) => <label key={key} className="text-xs font-semibold">{key.replace(/([A-Z])/g, ' $1')} (blank = unlimited)<input className={field} type="number" min={1} value={value ?? ''} onChange={event => setConfig({ ...config, pro: { ...config.pro, [key]: event.target.value === '' ? null : Number(event.target.value) } })} /></label>)}</fieldset>
        <fieldset><legend className="mb-3 font-bold">Free templates</legend><div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-3">{TEMPLATES.map(template => <label key={template.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={config.freeTemplateIds.includes(template.id)} onChange={event => setConfig({ ...config, freeTemplateIds: event.target.checked ? [...config.freeTemplateIds, template.id] : config.freeTemplateIds.filter(id => id !== template.id) })} />{template.name}</label>)}</div></fieldset>
        <fieldset className="space-y-3"><legend className="mb-3 font-bold">One-time Pro pricing (PHP)</legend>
            <p className="text-xs leading-5">Proposed regular price ₱850; promotional price ₱599. Pricing stays environment-managed until enabled here. Saving enabled pricing affects new checkout quotes.</p>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={config.pricing.enabled} onChange={event => setConfig({ ...config, pricing: { ...config.pricing, enabled: event.target.checked } })} />Use dashboard-managed pricing</label>
            <div className="grid gap-3 sm:grid-cols-2">{(['regularAmountMinor','promoAmountMinor'] as const).map(key => <label key={key} className="text-xs">{key === 'regularAmountMinor' ? 'Regular price (₱)' : 'Promotional price (₱)'}<input className={field} type="number" min={1} step="0.01" value={config.pricing[key] / 100} onChange={event => setConfig({ ...config, pricing: { ...config.pricing, [key]: Math.round(Number(event.target.value) * 100) } })} /></label>)}</div>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={config.pricing.promoEnabled} onChange={event => setConfig({ ...config, pricing: { ...config.pricing, promoEnabled: event.target.checked } })} />Enable scheduled promotion</label>
            <div className="grid gap-3 sm:grid-cols-2">{(['campaignId','campaignLabel'] as const).map(key => <label key={key} className="text-xs">{key}<input className={field} value={config.pricing[key]} onChange={event => setConfig({ ...config, pricing: { ...config.pricing, [key]: event.target.value } })} /></label>)}{(['startsAt','endsAt'] as const).map(key => <label key={key} className="text-xs">{key === 'startsAt' ? 'Starts at (UTC)' : 'Ends at (UTC)'}<input className={field} type="datetime-local" value={config.pricing[key]?.slice(0,16) || ''} onChange={event => setConfig({ ...config, pricing: { ...config.pricing, [key]: event.target.value ? new Date(event.target.value + 'Z').toISOString() : null } })} /></label>)}</div>
            {config.pricing.enabled && <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={pricingApproved} onChange={event => setPricingApproved(event.target.checked)} />I approve applying these prices to new checkout quotes.</label>}
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-3 font-bold">Stage-based nurture</legend><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={config.nurture.enabled} onChange={event => setConfig({ ...config, nurture: { ...config.nurture, enabled: event.target.checked } })} />Enable scheduled nurture</label><label className="block text-xs">Minimum days between promotional emails<input className={field} type="number" min={7} max={90} value={config.nurture.promotionCooldownDays} onChange={event => setConfig({ ...config, nurture: { ...config.nurture, promotionCooldownDays: Number(event.target.value) } })} /></label></fieldset>
        <p role="status" className="text-sm">{message}</p><button type="button" disabled={busy || version === 0 || (config.pricing.enabled && !pricingApproved)} onClick={() => void save()} className="min-h-11 rounded-xl bg-primary px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save plan & campaign settings'}</button>
        <div className="rounded-xl border border-border bg-white p-4"><h3 className="font-bold">Conversion funnel · last 30 days</h3>{report ? <><div className="mt-3 grid gap-3 sm:grid-cols-3">{Object.entries(report.counts || {}).map(([key,value]) => <p key={key} className="text-xs">{key.replaceAll('_',' ')}<strong className="block text-xl">{value}</strong></p>)}</div><p className="mt-4 text-sm">Free-to-paid account conversion: {((report.conversionRate || 0) * 100).toFixed(1)}% ({report.convertedAccounts || 0} / {report.eligibleFreeAccounts || 0}). {report.cohort}. Window starts {report.windowStart ? new Date(report.windowStart).toLocaleDateString() : 'at rollout'}.</p>{report.bySource?.map(row => <p className="mt-2 text-xs" key={row.source}>{row.source}: {row.purchases} purchases</p>)}</> : <p className="mt-2 text-sm">Reporting becomes available after the migration is applied.</p>}</div>
    </section>;
}
