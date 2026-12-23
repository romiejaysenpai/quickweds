'use client';

import Link from 'next/link';
import { useEffect, useState, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { getClientAccountProfile, getPostLoginRedirect } from '@/lib/account';
import { getCachedSession } from '@/lib/session-cache';
import { getTemplateUsePath } from '@/lib/template-use';
import { rememberSignatureSelection } from '@/lib/signature-layout';

type Props = { templateId: string; style?: string; className?: string; signatureFullLayout?: boolean };

export default function UseTemplateButton({ templateId, style, className, signatureFullLayout = false }: Props) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [hydrated, setHydrated] = useState(false);
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => setHydrated(true), []);

    const destination = getTemplateUsePath(templateId, style);
    const loginHref = destination.startsWith('/builder?') ? `/login?next=${encodeURIComponent(destination)}` : destination;
    const pending = hydrated && (loading || checking);

    const handleClick = async (event: MouseEvent<HTMLAnchorElement>) => {
        if (pending) { event.preventDefault(); return; }
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        rememberSignatureSelection(style || '', signatureFullLayout && destination.startsWith('/builder?'));
        if (!user || !destination.startsWith('/builder?')) return;
        event.preventDefault();
        setChecking(true);
        setError('');
        try {
            const { data } = await getCachedSession();
            const token = data.session?.access_token;
            if (!token) { router.push(loginHref); return; }
            const profile = await getClientAccountProfile(token);
            router.push(getPostLoginRedirect(profile, destination));
        } catch {
            setError('Unable to check your account. Please try again.');
        } finally {
            setChecking(false);
        }
    };

    return <span className="inline-flex min-w-0 flex-col">
        <Link
            href={loginHref}
            prefetch={false}
            onClick={handleClick}
            aria-disabled={pending || undefined}
            aria-busy={pending || undefined}
            className={className || 'inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'}
        >{pending ? 'Checking account…' : 'Use Template'}</Link>
        {error && <span role="alert" className="mt-2 text-xs leading-5 text-red-700">{error}</span>}
    </span>;
}
