'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Globe2, Loader2, RefreshCw } from 'lucide-react';
import { getCountryName } from '@/lib/countries';
import { getSafeSupabaseSession } from '@/lib/supabase-auth';

type SignupRow = { signup_month: string; country_code: string | null; signup_count: number };
type SignupReport = { rows: SignupRow[]; months: number; source: 'self_reported'; monthTimezone: 'UTC' };

function monthLabel(month: string) {
    return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${month}-01T00:00:00Z`));
}

export default function SignupLocationsPage() {
    const [months, setMonths] = useState(12);
    const [report, setReport] = useState<SignupReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [refreshVersion, setRefreshVersion] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const load = async () => {
            setLoading(true);
            setError('');
            setReport(null);
            try {
                const { session } = await getSafeSupabaseSession();
                if (!session?.access_token) throw new Error('Please sign in again to view signup reports.');
                const response = await fetch(`/api/admin/signup-locations?months=${months}`, {
                    headers: { Authorization: `Bearer ${session.access_token}` },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Unable to load signup locations.');
                if (!Array.isArray(data.rows)) throw new Error('The signup report returned an unexpected response.');
                if (!controller.signal.aborted) setReport(data as SignupReport);
            } catch (err) {
                if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Unable to load signup locations.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };
        void load();
        return () => controller.abort();
    }, [months, refreshVersion]);

    const totals = useMemo(() => {
        const countries = new Map<string, number>();
        let total = 0;
        let unknown = 0;
        for (const row of report?.rows || []) {
            total += row.signup_count;
            if (!row.country_code) unknown += row.signup_count;
            const name = getCountryName(row.country_code);
            countries.set(name, (countries.get(name) || 0) + row.signup_count);
        }
        return { total, unknown, countries: [...countries].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
    }, [report]);

    return (
        <main className="min-h-screen bg-background px-4 py-8">
            <div className="mx-auto max-w-5xl rounded-3xl border border-border bg-white p-5 shadow-xl sm:p-8">
                <header className="border-b border-border pb-6">
                    <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-bold text-primary hover:underline">Back to Admin Hub</Link>
                    <h1 className="mt-3 flex items-center gap-3 font-serif text-3xl font-bold text-foreground"><Globe2 aria-hidden="true" className="h-7 w-7 shrink-0 text-primary" />Signup locations</h1>
                    <p className="mt-3 max-w-3xl text-sm leading-7 text-text-secondary">
                        Current self-reported country of residence, grouped by signup month. This is not wedding location or a record of where someone lived when they signed up. Only aggregate counts are shown.
                    </p>
                    <div className="mt-5 flex flex-wrap items-end gap-4">
                        <label className="text-sm font-bold text-foreground">Signup period
                            <select value={months} onChange={(event) => setMonths(Number(event.target.value))} className="mt-2 block min-h-11 rounded-xl border border-border bg-white px-3 text-sm font-normal">
                                {[3, 6, 12, 24].map((count) => <option key={count} value={count}>Last {count} months</option>)}
                            </select>
                        </label>
                        <button type="button" disabled={loading} onClick={() => setRefreshVersion((value) => value + 1)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-primary disabled:opacity-60"><RefreshCw aria-hidden="true" className="h-4 w-4" />Refresh report</button>
                    </div>
                    <p className="mt-3 text-xs leading-6 text-text-secondary">Months use UTC and include the current partial month. Deleted and anonymous accounts are excluded. Missing profiles and unanswered countries count as Unknown.</p>
                </header>

                {loading && <p role="status" className="flex items-center gap-2 py-10 text-sm text-text-secondary"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />Loading signup report…</p>}
                {error && <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} Use Refresh report to try again.</p>}
                {!loading && !error && report && (
                    <>
                        <div className="my-6 grid gap-4 sm:grid-cols-3">
                            {[
                                { label: 'Total signups', value: totals.total },
                                { label: 'Country provided', value: totals.total - totals.unknown },
                                { label: 'Unknown', value: totals.unknown },
                            ].map((stat) => <div key={stat.label} className="rounded-2xl border border-border bg-neutral p-4"><p className="text-sm text-text-secondary">{stat.label}</p><p className="mt-2 text-3xl font-bold text-foreground">{stat.value.toLocaleString()}</p></div>)}
                        </div>
                        {totals.total === 0 ? <p className="rounded-2xl border border-border p-6 text-sm text-text-secondary">No signups were found in this period.</p> : (
                            <div className="grid gap-8 lg:grid-cols-2">
                                <section aria-labelledby="country-totals">
                                    <h2 id="country-totals" className="mb-3 font-serif text-xl font-bold text-foreground">By country</h2>
                                    <table className="w-full text-left text-sm"><caption className="sr-only">Signup totals by current residence country for the selected period</caption><thead><tr className="border-b border-border"><th scope="col" className="py-3 pr-3">Residence country</th><th scope="col" className="py-3 text-right">Signups</th></tr></thead><tbody>{totals.countries.map(([name, count]) => <tr key={name} className="border-b border-border"><th scope="row" className="py-3 pr-3 font-normal">{name}</th><td className="py-3 text-right tabular-nums">{count.toLocaleString()}</td></tr>)}</tbody></table>
                                </section>
                                <section aria-labelledby="monthly-totals">
                                    <h2 id="monthly-totals" className="mb-3 font-serif text-xl font-bold text-foreground">By signup month and country</h2>
                                    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Monthly signup counts by current residence country in UTC</caption><thead><tr className="border-b border-border"><th scope="col" className="py-3 pr-3">Month</th><th scope="col" className="py-3 pr-3">Residence country</th><th scope="col" className="py-3 text-right">Signups</th></tr></thead><tbody>{report.rows.map((row) => <tr key={`${row.signup_month}:${row.country_code || 'unknown'}`} className="border-b border-border"><th scope="row" className="whitespace-nowrap py-3 pr-3 font-normal">{monthLabel(row.signup_month)}</th><td className="py-3 pr-3">{getCountryName(row.country_code)}</td><td className="py-3 text-right tabular-nums">{row.signup_count.toLocaleString()}</td></tr>)}</tbody></table></div>
                                </section>
                            </div>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
