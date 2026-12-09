'use client';

import Link from 'next/link';
import MonetizationSettings from '@/components/admin/MonetizationSettings';
import { AlertTriangle, Lock, Power, ShieldCheck, Zap } from 'lucide-react';

export default function AdminSettingsPage() {
    return (
        <div className="min-h-screen bg-background px-4 py-8">
            <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-white p-5 shadow-xl sm:p-8">
                <div className="mb-8 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                            <ShieldCheck className="h-4 w-4" />
                            Admin Console
                        </p>
                        <h1 className="mt-2 font-serif text-3xl font-bold text-foreground">Platform Settings</h1>
                        <p className="mt-2 text-sm leading-6 text-text-secondary">
                            Global application behavior and runtime feature flags.
                        </p>
                    </div>
                    <Link href="/admin" className="inline-flex rounded-xl border border-border px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5">
                        Back to Hub
                    </Link>
                </div>

                <MonetizationSettings />

                <div className="mt-6 mb-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div className="space-y-1 text-sm text-amber-950">
                            <p className="font-bold">Read-only status — not yet backed by runtime persistence</p>
                            <p className="text-xs leading-5 text-amber-900/90">
                                These switches are disabled so no one mistakes local UI state for an active production change. Manage production maintenance windows, signups, and feature environment variables directly in Vercel and Supabase.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="space-y-6 opacity-75">
                    <div className="rounded-2xl border border-border bg-neutral/20 p-6">
                        <div className="mb-4 flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-error-text/10 text-error-text">
                                <Power className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="font-bold text-foreground">Maintenance Mode</h2>
                                <p className="text-xs text-text-secondary">Managed via Vercel Edge Config / deployment routing (not toggled here).</p>
                            </div>
                        </div>
                        <div className="flex items-center justify-between rounded-xl border border-border bg-white p-4">
                            <span className="text-sm font-semibold text-foreground">Maintenance Mode</span>
                            <span className="rounded-full border border-border bg-neutral px-3 py-1 text-[10px] font-black uppercase tracking-widest text-text-secondary">Off (Env Managed)</span>
                        </div>
                    </div>

                    <div className="rounded-2xl border border-border bg-neutral/20 p-6">
                        <div className="mb-4 flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                                <Zap className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="font-bold text-foreground">Feature Flags</h2>
                                <p className="text-xs text-text-secondary">Current production defaults.</p>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <div className="flex items-center justify-between rounded-xl border border-border bg-white p-4">
                                <div>
                                    <span className="block text-sm font-semibold text-foreground">Supplier Directory</span>
                                    <span className="text-xs text-text-secondary">Public directory and supplier moderation active.</span>
                                </div>
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-700">Active</span>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-2xl border border-border bg-neutral/20 p-6">
                        <div className="mb-4 flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                                <Lock className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="font-bold text-foreground">Security &amp; Access</h2>
                                <p className="text-xs text-text-secondary">Managed via Supabase Auth provider settings.</p>
                            </div>
                        </div>
                        <div className="flex items-center justify-between rounded-xl border border-border bg-white p-4">
                            <div>
                                <span className="block text-sm font-semibold text-foreground">New Account Signups</span>
                                <span className="text-xs text-text-secondary">Controlled in Supabase Authentication settings.</span>
                            </div>
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-700">Enabled</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
