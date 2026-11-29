'use client';

import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';
import { isNativeAppShell } from '@/lib/capacitor';
import { copyToClipboard } from '@/lib/client-clipboard';
import { toSafeHttpUrl } from '@/lib/url-safety';

export async function openExternalUrl(url: string) {
    const safeUrl = toSafeHttpUrl(url);
    if (!safeUrl) return;

    if (isNativeAppShell()) {
        await Browser.open({
            url: safeUrl,
            presentationStyle: 'popover',
        });
        return;
    }

    const opened = window.open(safeUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
        window.location.href = safeUrl;
    }
}

export async function shareTextOrUrl({
    title,
    text,
    url,
    dialogTitle,
}: {
    title?: string;
    text?: string;
    url?: string;
    dialogTitle?: string;
}) {
    if (isNativeAppShell()) {
        await Share.share({ title, text, url, dialogTitle });
        return;
    }

    if (navigator.share) {
        await navigator.share({ title, text, url });
        return;
    }

    if (url) {
        await copyToClipboard(url);
    }
}
