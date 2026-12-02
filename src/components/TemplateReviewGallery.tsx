'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { CANVA_WEDDING_DESIGNS } from '@/lib/canva-wedding-designs';
import { TEMPLATES } from '@/lib/template-catalog';
import { makeTemplateReviewWedding, TEMPLATE_REVIEW_DESIGNS } from '@/lib/template-review';
import type { AttireArtworkStyle } from '@/lib/dress-code';
import type { Wedding } from '@/types/wedding';

function ReviewFrame({ wedding, width, section, label }: { wedding: Wedding; width: number; section: string; label: string }) {
    const iframe = useRef<HTMLIFrameElement>(null);
    const container = useRef<HTMLDivElement>(null);
    const [availableWidth, setAvailableWidth] = useState(320);
    const [ready, setReady] = useState(false);
    const [previewError, setPreviewError] = useState('');
    const channel = `review-${wedding.template}-${wedding.template_style}-${width}`;
    const revision = useRef(0);
    const payload = useMemo(() => ({ wedding, gallery: Array.isArray(wedding.gallery_images) ? wedding.gallery_images : [] }), [wedding]);
    useEffect(() => {
        if (!container.current) return;
        const observer = new ResizeObserver(entries => setAvailableWidth(entries[0].contentRect.width));
        observer.observe(container.current);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const send = () => {
            revision.current += 1;
            iframe.current?.contentWindow?.postMessage({ type: 'UPDATE_PREVIEW', ...payload, previewRevision: revision.current }, location.origin);
        };
        const receive = (event: MessageEvent) => {
            if (event.origin === location.origin && event.source === iframe.current?.contentWindow && event.data?.type === 'PREVIEW_READY') { setReady(true); send(); }
        };
        window.addEventListener('message', receive);
        send();
        return () => window.removeEventListener('message', receive);
    }, [payload, section]);
    const scale = Math.min(1, availableWidth / width);
    const height = width < 600 ? 812 : 1000;
    const openPreview = (event: MouseEvent<HTMLAnchorElement>) => {
        try {
            window.localStorage.setItem(`quickweds-builder-preview:${channel}`, JSON.stringify({ type: 'UPDATE_PREVIEW', ...payload, previewRevision: 0 }));
            setPreviewError('');
        } catch {
            event.preventDefault();
            setPreviewError('Could not open a separate preview. You can still use the embedded comparison.');
        }
    };
    return <div className="min-w-0 space-y-2" data-template-review-device={width < 600 ? 'mobile' : 'desktop'}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><strong>{label} · {width}px</strong><a href={`/preview?preview=${channel}&review=1&section=${section}`} target="_blank" rel="noopener" onClick={openPreview} className="inline-flex min-h-11 items-center underline underline-offset-4">Open full preview</a></div>
        {previewError && <p role="alert" className="text-xs leading-5">{previewError}</p>}
        <div ref={container} className="relative w-full overflow-hidden rounded-xl border border-border bg-white" style={{ height: height * scale }}>
            {!ready && <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-text-secondary">Loading live layout…</p>}
            <iframe ref={iframe} title={label} src={`/preview?preview=${channel}&review=1&section=${section}`} loading="lazy" sandbox="allow-same-origin allow-scripts" style={{ width, minWidth: width, maxWidth: 'none', height, transform: `scale(${scale})`, transformOrigin: 'top left', border: 0, opacity: ready ? 1 : 0 }} />
        </div>
    </div>;
}

export default function TemplateReviewGallery() {
    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('originals');
    const [section, setSection] = useState('attire');
    const [longNames, setLongNames] = useState(false);
    const [photos, setPhotos] = useState(false);
    const [attireStyle, setAttireStyle] = useState<AttireArtworkStyle>('formal');
    const [page, setPage] = useState(0);
    const designs = useMemo(() => {
        const all = mode === 'canva' ? TEMPLATE_REVIEW_DESIGNS.filter(design => CANVA_WEDDING_DESIGNS.some(item => item.id === design.style)) : mode === 'all' ? TEMPLATE_REVIEW_DESIGNS : TEMPLATES.map(template => ({ key: `${template.id}:default`, template: template.id, style: 'default', name: template.name, styleName: 'Original layout' }));
        const search = query.trim().toLowerCase();
        return all.filter(design => `${design.name} ${design.styleName} ${design.template} ${design.style}`.toLowerCase().includes(search));
    }, [query, mode]);
    const pages = Math.max(1, Math.ceil(designs.length / 2));
    const currentPage = Math.min(page, pages - 1);
    return <main className="mx-auto max-w-7xl space-y-7 px-4 py-10 sm:px-6">
        <Link href="/templates" className="text-sm underline underline-offset-4">Back to templates</Link>
        <div><h1 className="font-serif text-3xl sm:text-4xl">Template review gallery</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-text-secondary">Compare real layouts at phone and desktop widths. All previews use sample content. Forms and links inside previews are disabled.</p></div>
        <div className="grid gap-4 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-2 text-sm"><span>Find a design</span><input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="Name or template ID" className="min-h-11 w-full rounded-lg border border-border px-3" /></label>
            <label className="space-y-2 text-sm"><span>Design collection</span><select value={mode} onChange={event => { setMode(event.target.value); setPage(0); }} className="min-h-11 w-full rounded-lg border border-border px-3"><option value="originals">{TEMPLATES.length} original templates</option><option value="canva">Canva-style Wedding Pages</option><option value="all">All {TEMPLATE_REVIEW_DESIGNS.length} selectable styles</option></select></label>
            <label className="space-y-2 text-sm"><span>Preview section</span><select value={section} onChange={event => setSection(event.target.value)} className="min-h-11 w-full rounded-lg border border-border px-3"><option value="top">Cover</option><option value="details">Wedding details</option><option value="attire">Attire</option><option value="gallery">Gallery</option><option value="rsvp">RSVP</option></select></label>
            <label className="space-y-2 text-sm"><span>Attire artwork</span><select value={attireStyle} onChange={event => setAttireStyle(event.target.value as AttireArtworkStyle)} className="min-h-11 w-full rounded-lg border border-border px-3"><option value="formal">Gowns & suits</option><option value="filipino">Filipiniana & Barong Tagalog</option><option value="modest">Covered gowns & suits</option></select></label>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={longNames} onChange={event => setLongNames(event.target.checked)} />Test long names</label>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={photos} onChange={event => setPhotos(event.target.checked)} />Include sample photos</label>
        </div>
        <p role="status" className="text-sm text-text-secondary">{designs.length} designs · page {currentPage + 1} of {pages}</p>
        {designs.length === 0 && <p className="rounded-xl border border-border p-6">No matching designs. Try another name or ID.</p>}
        <div className="space-y-8">{designs.slice(currentPage * 2, currentPage * 2 + 2).map(design => {
            const wedding = makeTemplateReviewWedding(design.template, design.style, { longNames, photos, attireStyle });
            return <article key={design.key} data-template-review={design.key} className="space-y-4 rounded-2xl border border-border bg-neutral/40 p-3 sm:p-5"><div><h2 className="font-serif text-xl">{design.name}</h2><p className="mt-1 text-xs text-text-secondary">{design.styleName} · {design.template} / {design.style}</p></div><div className="grid items-start gap-6 lg:grid-cols-[minmax(0,375px)_minmax(0,1fr)]"><ReviewFrame wedding={wedding} width={375} section={section} label={`${design.name} mobile`} /><ReviewFrame wedding={wedding} width={1440} section={section} label={`${design.name} desktop`} /></div></article>;
        })}</div>
        <nav aria-label="Review gallery pages" className="flex items-center justify-between gap-4"><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="min-h-11 rounded-xl border border-border px-5 disabled:opacity-40">Previous</button><span className="text-sm">{currentPage + 1} / {pages}</span><button type="button" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)} className="min-h-11 rounded-xl border border-border px-5 disabled:opacity-40">Next</button></nav>
    </main>;
}
