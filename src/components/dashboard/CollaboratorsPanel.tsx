'use client';
import { emailOperationId, completeEmailOperation } from '@/lib/email-operation';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, UserPlus, X } from 'lucide-react';
import {
    acceptWeddingInvite,
    listWeddingCollaborators,
    removeWeddingCollaborator,
    type CollaboratorRole,
    type CollaboratorStatus,
    type WeddingCollaborator,
} from '@/lib/wedding-features';
import UpgradeButton from '@/components/UpgradeButton';
import { usePlanConfig } from '@/hooks/usePlanConfig';
import { getCachedSession } from '@/lib/session-cache';

interface CollaboratorsPanelProps {
    weddingId: string;
    currentUserId?: string;
    currentUserEmail?: string | null;
    canManage: boolean;
    isOwner?: boolean;
    hasPlannerPro?: boolean;
}

const ROLE_COPY: Record<CollaboratorRole, string> = {
    partner: 'Partner',
    coordinator: 'Coordinator',
};

const STATUS_COPY: Record<CollaboratorStatus, string> = {
    pending: 'Pending',
    accepted: 'Accepted',
};

export default function CollaboratorsPanel({
    weddingId,
    currentUserId,
    currentUserEmail,
    canManage,
    isOwner = false,
    hasPlannerPro = false,
}: CollaboratorsPanelProps) {
    const FREE_PLAN_LIMITS = usePlanConfig().free;
    const [loading, setLoading] = useState(true);
    const [collaborators, setCollaborators] = useState<WeddingCollaborator[]>([]);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState<CollaboratorRole>('partner');
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const loadCollaborators = useCallback(async () => {
        setLoading(true);
        const rows = await listWeddingCollaborators(weddingId);
        setCollaborators(rows);
        setLoading(false);
    }, [weddingId]);

    useEffect(() => {
        void loadCollaborators();
    }, [loadCollaborators]);

    const submitInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentUserId || !inviteEmail.trim()) return;

        setSubmitting(true);
        setNotice(null);
        try {
            const invitedAddress = inviteEmail.trim().toLowerCase();
            const isExistingCollaborator = collaborators.some((c) => (c.email || '').toLowerCase() === invitedAddress);
            if (!hasPlannerPro && (inviteRole !== 'partner' || (!isExistingCollaborator && collaborators.length >= FREE_PLAN_LIMITS.collaborators))) {
                throw new Error('Free workspaces include 1 partner collaborator. Upgrade to Planner Pro for coordinators and more helpers.');
            }
            const { data } = await getCachedSession();
            const token = data.session?.access_token;
            if (!token) throw new Error('Please login again and retry.');

            const response = await fetch('/api/collaborators/invite', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    weddingId,
                    requestId:emailOperationId(weddingId,`collaborator:${invitedAddress}:${inviteRole}`),
                    email: invitedAddress,
                    role: inviteRole,
                }),
            });

            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Failed to invite collaborator');

            if(result.emailSent)completeEmailOperation(weddingId,`collaborator:${invitedAddress}:${inviteRole}`);
            setInviteEmail('');
            const emailError = typeof result.emailError === 'string' ? result.emailError : '';
            setNotice({
                type: 'success',
                message: result.emailSent
                    ? `Invite added and email sent to ${invitedAddress}. They can sign in with that email and accept it from their dashboard.`
                    : `Invite added for ${invitedAddress}, but the email could not be sent.${emailError ? ` Email service said: ${emailError}` : ' Check Resend configuration.'} They can still sign in with that email and accept it from their dashboard.`,
            });
            await loadCollaborators();
        } catch (error) {
            setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Failed to invite collaborator' });
        } finally {
            setSubmitting(false);
        }
    };

    const acceptInvite = async (collaboratorId: string) => {
        try {
            await acceptWeddingInvite(collaboratorId);
            await loadCollaborators();
        } catch (error) {
            alert(error instanceof Error ? error.message : 'Failed to accept invite');
        }
    };

    const [savingFinance, setSavingFinance] = useState(false);
    async function setFinanceAccess(collaboratorId: string, enabled: boolean) {
        setSavingFinance(true);
        try {
            const token = (await getCachedSession()).data.session?.access_token;
            if (!token) throw new Error('Please sign in again.');
            const response = await fetch('/api/collaborators/list', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify({ weddingId, collaboratorId, enabled }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to save permission.');
            setCollaborators(rows => rows.map(row => row.id === collaboratorId ? { ...row, can_manage_finances: enabled } : row));
            setNotice({ type: 'success', message: enabled ? 'Coordinator can now manage vendor payments and budget items.' : 'Coordinator access to vendor payments and budget items removed.' });
        } catch (error) {
            setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Unable to save permission.' });
        } finally {
            setSavingFinance(false);
        }
    }

    const removeInvite = async (collaboratorId: string, email: string) => {
        if (!window.confirm(`Remove ${email} from this wedding workspace?`)) return;
        try {
            const { data } = await getCachedSession();
            const token = data.session?.access_token;
            if (!token) throw new Error('Please sign in again.');

            const response = await fetch('/api/collaborators/list', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ weddingId, collaboratorId }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.error || 'Failed to remove collaborator');
            }
            await loadCollaborators();
        } catch (error) {
            setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Failed to remove collaborator' });
        }
    };

    return (
        <div className="@container/collaborators min-w-0 rounded-xl border border-border bg-white p-4 soft-shadow sm:rounded-3xl sm:p-6 md:p-8">
            <div className="space-y-1">
                <h3 className="flex items-center gap-2 text-lg font-serif font-bold text-foreground sm:text-xl">
                    <ShieldCheck className="h-5 w-5 flex-shrink-0 text-primary" /> Collaboration Access
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary">Invite a partner or coordinator to work inside this wedding workspace.</p>
            </div>

            {canManage && (
                <div className="mt-5 space-y-3">
                    {!hasPlannerPro && (
                        <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs font-semibold text-text-secondary">
                                Free includes {FREE_PLAN_LIMITS.collaborators} partner collaborator. Planner Pro unlocks coordinators and more helpers.
                            </p>
                            <UpgradeButton weddingId={weddingId} variant="outlined" className="justify-center text-sm" />
                        </div>
                    )}
                    <form onSubmit={submitInvite} className="grid grid-cols-1 items-stretch gap-3 @min-[38rem]/collaborators:grid-cols-[minmax(0,1fr)_10rem_auto]">
                        <input
                            type="email"
                            placeholder="partner@example.com"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            className="h-12 w-full min-w-0 rounded-xl border border-border bg-neutral px-4 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                        />
                        <select
                            value={inviteRole}
                            onChange={(e) => setInviteRole(e.target.value as CollaboratorRole)}
                            className="h-12 w-full min-w-0 rounded-xl border border-border bg-neutral px-4 text-sm font-bold outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                        >
                            <option value="partner">Partner</option>
                            <option value="coordinator">Coordinator</option>
                        </select>
                        <button
                            type="submit"
                            disabled={submitting || !inviteEmail.trim() || (!hasPlannerPro && (inviteRole !== 'partner' || collaborators.length >= FREE_PLAN_LIMITS.collaborators))}
                            className="inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition-all hover:bg-primary-hover disabled:opacity-50"
                        >
                            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                            Invite
                        </button>
                    </form>
                    {notice && (
                        <p className={`rounded-xl border px-4 py-3 text-xs font-bold ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-600'}`}>
                            {notice.message}
                        </p>
                    )}
                </div>
            )}

            {loading ? (
                <div className="mt-5 flex items-center justify-center py-6">
                    <Loader2 className="w-5 h-5 text-primary animate-spin" />
                </div>
            ) : collaborators.length === 0 ? (
                <p className="mt-5 text-sm text-text-secondary">No collaborators added yet.</p>
            ) : (
                <div className="mt-5 space-y-3">
                    {collaborators.map((collaborator) => {
                        const isOwnInvite = collaborator.email.toLowerCase() === (currentUserEmail || '').toLowerCase();

                        return (
                            <div key={collaborator.id} className="grid grid-cols-1 items-center gap-3 rounded-2xl border border-border bg-neutral/40 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-bold text-foreground" title={collaborator.email}>{collaborator.email}</p>
                                    <p className="text-[10px] uppercase tracking-widest font-black text-text-secondary/60">
                                        {ROLE_COPY[collaborator.role]} · {STATUS_COPY[collaborator.status]}
                                    </p>
                                    {isOwner && collaborator.role === 'coordinator' && collaborator.status === 'accepted' && (
                                        <label className="mt-2 flex min-h-11 items-center gap-2 text-xs leading-relaxed">
                                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" disabled={savingFinance}
                                                checked={collaborator.can_manage_finances === true}
                                                onChange={event => setFinanceAccess(collaborator.id, event.target.checked)} />
                                            Allow this coordinator to view, edit and delete vendors, prices, budget items and installments. When off, only vendor contacts are shared from these tools.
                                        </label>
                                    )}
                                </div>
                                <div className="flex min-w-0 items-center justify-start gap-2 md:justify-end">
                                    {collaborator.status === 'pending' && isOwnInvite && (
                                        <button
                                            onClick={() => acceptInvite(collaborator.id)}
                                            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-xs font-bold text-white transition-all hover:bg-primary-hover"
                                        >
                                            Accept Invite
                                        </button>
                                    )}
                                    {(canManage || isOwnInvite) && (
                                        <button
                                            type="button"
                                            onClick={() => removeInvite(collaborator.id, collaborator.email)}
                                            className="h-11 w-11 rounded-xl border border-border text-text-secondary hover:text-red-500 hover:border-red-200 transition-all inline-flex items-center justify-center"
                                            title="Remove collaborator"
                                            aria-label={`Remove ${collaborator.email}`}
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
