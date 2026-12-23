'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import UseTemplateButton from '@/components/UseTemplateButton';
import { getTemplateUseIntent, getTemplateUsePath } from '@/lib/template-use';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import type { Wedding } from '@/types/wedding';
import { getWeddingPageStyle, getWeddingThemeAttributes, renderWeddingTemplate } from './TemplateRenderer';
import studioStyles from './InvitationsStudioTemplate.module.css';

type Props = { templateId: string; style?: string; name: string; children?: ReactNode; wedding?: Wedding; fullBleed?: boolean;
    switchLayout?: { href: string; label: string }; supplemental?: boolean };

/** Public sample boundary: form handlers cannot send RSVP or guestbook submissions. */
export default function PublicTemplatePreview({ templateId, style, name, children, wedding, fullBleed = false, switchLayout, supplemental }: Props) {
    const [sampleNotice, setSampleNotice] = useState(false);
    const selection = getTemplateUseIntent(getTemplateUsePath(templateId, style));
    const theme = wedding ? getWeddingThemeAttributes(wedding) : null;
    return <div className={`min-h-screen bg-white text-foreground ${fullBleed ? '' : 'pb-[calc(5rem+env(safe-area-inset-bottom))]'}`}>
        <header aria-label="Sample preview" className={fullBleed ? `${studioStyles.previewHeader} absolute top-[max(1rem,env(safe-area-inset-top))] left-3 z-50 text-xs` : 'border-b border-border bg-white px-4 py-3 text-center text-sm'}>
            <p className={fullBleed ? 'sr-only' : undefined}><strong>{name}</strong> sample · Preview only</p>
            <p className={fullBleed ? 'sr-only' : 'mt-1 text-xs text-text-secondary'}>Example details. Forms do not send replies or save information.</p>
            <Link href="/templates" className={fullBleed ? 'inline-flex min-h-11 items-center rounded-full bg-white/85 px-3 font-semibold text-foreground shadow-sm' : 'mt-1 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4'}>
                {fullBleed ? <><span aria-hidden>‹ Preview</span><span className="sr-only">All templates</span></> : 'All templates'}
            </Link>
            {switchLayout && <Link data-layout-switch href={switchLayout.href} className="ml-1 inline-flex min-h-11 items-center rounded-full bg-[#713346] px-3 text-xs font-bold text-white shadow-sm hover:bg-[#592536]">
                {switchLayout.label}
            </Link>}
        </header>
        <div data-public-template-preview onSubmitCapture={(event) => { event.preventDefault(); event.stopPropagation(); setSampleNotice(true); }}>
            {wedding && theme ? <WeddingFontProvider fontStyle={wedding.font_style}>
                <div {...theme} className={`wedding-page ${theme.className}`} style={getWeddingPageStyle(wedding)}>
                    {renderWeddingTemplate({ wedding, gallery: wedding.gallery_images as string[], isExpired: false })}
                </div>
            </WeddingFontProvider> : children}
        </div>
        <section aria-label="Use this template" className="border-t border-border bg-neutral px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
            <h2 className="font-serif text-2xl font-bold text-foreground">Make {name} your own</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-text-secondary">Sign in or create an account to add your wedding details and photos.</p>
            <p className="mt-2 text-xs font-semibold text-primary">{selection?.requiresPro ? 'Free to build and preview · Pro to publish' : 'Free to build, preview, and publish'}</p>
            <div className="mt-4" role={fullBleed ? 'complementary' : undefined} aria-label={fullBleed ? 'Template preview actions' : undefined}>
                <UseTemplateButton templateId={templateId} style={style} signatureFullLayout={supplemental} />
            </div>
            {sampleNotice && <p role="status" className="mt-3 text-sm text-text-secondary">This is a sample. No reply or information was sent.</p>}
        </section>
        {!fullBleed && <aside aria-label="Template preview actions" className="fixed inset-x-0 bottom-0 z-[1000] border-t border-border bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground" title={name}>{name}</p>
                    <p className="mt-1 text-xs text-text-secondary">Preview only</p>
                </div>
                <div className="shrink-0"><UseTemplateButton templateId={templateId} style={style} /></div>
            </div>
        </aside>}
    </div>;
}
