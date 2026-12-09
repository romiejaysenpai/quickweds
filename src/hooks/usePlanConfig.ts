'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_MONETIZATION, monetizationSchema, type MonetizationConfig, type PlanStatus } from '@/lib/monetization';
import { getCachedSession } from '@/lib/session-cache';
let cached: { config: MonetizationConfig; expires: number } | null = null;
let pending: Promise<MonetizationConfig> | null = null;
export function usePlanConfig() {
    const [config, setConfig] = useState(cached?.config || DEFAULT_MONETIZATION);
    useEffect(() => {
        let active = true;
        if (cached && cached.expires > Date.now()) return;
        pending ||= fetch('/api/monetization/config', { cache: 'no-store' }).then(async response => { if (!response.ok) throw new Error('Plan unavailable'); const data = await response.json(); const config = monetizationSchema.parse(data.config); cached = { config, expires: Date.now() + 60000 }; return config; }).finally(() => { pending = null; });
        void pending.then(value => { if (active) setConfig(value); }).catch(() => {});
        return () => { active = false; };
    }, []);
    return config;
}
export function usePlanStatus(weddingId: string) {
    const [result, setResult] = useState<{ id: string; status: PlanStatus } | null>(null);
    const [revision, setRevision] = useState(0);
    useEffect(() => { const refresh = () => setRevision(value => value + 1); window.addEventListener('quickweds:plan-usage', refresh); window.addEventListener('focus', refresh); return () => { window.removeEventListener('quickweds:plan-usage', refresh); window.removeEventListener('focus', refresh); }; }, []);
    useEffect(() => {
        let active = true;
        if (!weddingId) return;
        void (async () => {
            const { data } = await getCachedSession();
            if (!data.session) return;
            const response = await fetch(`/api/monetization/status?weddingId=${encodeURIComponent(weddingId)}`, { cache: 'no-store', headers: { Authorization: `Bearer ${data.session.access_token}` } });
            if (response.ok && active) { const value = await response.json(); if (value && typeof value.hasPro === 'boolean' && value.limits && value.usage) setResult({ id: weddingId, status: value }); }
        })().catch(() => {});
        return () => { active = false; };
    }, [weddingId, revision]);
    return result?.id === weddingId ? result.status : null;
}
