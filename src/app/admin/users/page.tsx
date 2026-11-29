'use client';

import Link from 'next/link';
import { ShieldCheck, Users } from 'lucide-react';

export default function AdminUsersPage() {
    return (
        <div className="min-h-screen bg-background px-4 py-8">
            <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-white p-5 shadow-xl sm:p-8">
                <div className="mb-6 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                            <ShieldCheck className="h-4 w-4" />
                            Admin Console
                        </p>
                        <h1 className="mt-2 font-serif text-3xl font-bold text-foreground">User Management</h1>
                        <p className="mt-2 text-sm leading-6 text-text-secondary">
                            Account directory and plan lookup for QuickWeds couples and suppliers.
                        </p>
                    </div>
                    <Link href="/admin" className="inline-flex rounded-xl border border-border px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5">
                        Back to Hub
                    </Link>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-left">
                    <div className="flex items-start gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                            <Users className="h-5 w-5" />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-base font-bold text-amber-950">Not yet connected to live user directory</h2>
                            <p className="text-sm leading-6 text-amber-900/90">
                                In-app user administration is intentionally disabled until a verified server-side admin users endpoint is wired with audit logging.
                            </p>
                            <p className="text-xs leading-5 text-amber-900/80">
                                To inspect or manage live user accounts, plan statuses, or email verification right now, use the Supabase Auth dashboard or the{' '}
                                <Link href="/admin/support-agent" className="font-bold underline">Support Agent</Link> queue.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
