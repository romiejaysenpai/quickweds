'use client';

import type { ChangeEvent } from 'react';
import { type AttireArtworkSettings, type AttireGroup } from '@/lib/dress-code';

export default function AttireArtworkEditor({ group, label, value = {}, dressColor, suitColor, palette, reference, onChange, onUpload, onRemove }: {
    group: AttireGroup;
    label: string;
    value?: AttireArtworkSettings;
    dressColor: string;
    suitColor: string;
    palette: string[];
    reference?: string;
    onChange: (settings: AttireArtworkSettings) => void;
    onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
    onRemove: () => void;
}) {
    const mixed = group === 'guests' || group === 'sponsors';
    const count = mixed ? (group === 'sponsors' && (!value.style || value.style === 'formal') ? 1 : 3) : 6;
    const kinds = group === 'groomsmen' ? ['suit'] as const : group === 'bridesmaids' ? ['dress'] as const : ['dress', 'suit'] as const;
    const fill = (kind: 'dress' | 'suit', color: string, index: number) => {
        const field = kind === 'dress' ? 'dressColors' : 'suitColors';
        const fallback = kind === 'dress' ? dressColor : suitColor;
        const next = Array.from({ length: count }, (_, i) => value[field]?.[i] || fallback);
        next[index] = color;
        onChange({ ...value, [field]: next });
    };
    return <details className="rounded-2xl border border-border bg-white p-4 sm:p-5" data-attire-editor={group}>
        <summary className="min-h-11 cursor-pointer font-semibold">{label}: artwork & references</summary>
        <div className="mt-4 space-y-5">
            <label className="block space-y-2 text-sm"><span>Illustration style</span>
                <select value={value.style || 'formal'} onChange={event => onChange({ ...value, style: event.target.value as AttireArtworkSettings['style'] })} className="min-h-11 w-full rounded-xl border border-border bg-white p-3">
                    <option value="formal">Gowns & suits</option>
                    <option value="filipino">{group === 'groomsmen' ? 'Barong Tagalog' : group === 'bridesmaids' ? 'Filipiniana' : 'Filipiniana & Barong Tagalog'}</option>
                    {group !== 'groomsmen' && <option value="modest">{mixed ? 'Covered gowns & suits' : 'Covered gowns'}</option>}
                </select>
            </label>
            <p className="text-xs leading-5 text-text-secondary">Change individual outfits from left to right. Your written dress code stays as entered. Watercolor shades are illustrative; use a fabric reference for exact matching.</p>
            {kinds.map(kind => <fieldset key={kind} className="space-y-2"><legend className="mb-2 text-sm font-medium">{kind === 'dress' ? 'Dress colors' : value.style === 'filipino' ? 'Barong colors' : 'Suit colors'}</legend>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">{Array.from({ length: count }, (_, index) => <label key={index} className="flex min-w-0 flex-col items-center gap-1 text-xs">
                    <input aria-label={`${label} ${kind} ${index + 1} color`} type="color" value={(kind === 'dress' ? value.dressColors?.[index] : value.suitColors?.[index]) || (kind === 'dress' ? dressColor : suitColor)} onChange={event => fill(kind, event.target.value, index)} className="h-11 w-11 cursor-pointer rounded-lg border border-border p-1" />
                    <span>{index + 1}</span>
                </label>)}</div>
                {palette.length > 1 && <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-xs" onClick={() => onChange({ ...value, [kind === 'dress' ? 'dressColors' : 'suitColors']: Array.from({ length: count }, (_, i) => palette[i % palette.length]) })}>Use palette across {kind === 'dress' ? 'dresses' : 'outfits'}</button>}
            </fieldset>)}
            <button type="button" onClick={() => onChange({ ...value, dressColors: undefined, suitColors: undefined })} className="min-h-11 text-sm underline underline-offset-4">Use shared outfit colors</button>
            <div className="space-y-3 border-t border-border pt-4">
                <label className="block space-y-2 text-sm"><span>Upload an outfit or fabric reference</span><input aria-label={`${label} outfit reference`} type="file" accept="image/jpeg,image/png,image/webp" onChange={onUpload} className="block min-h-11 w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:p-3 file:text-primary" /></label>
                <p className="text-xs leading-5 text-text-secondary">JPG, PNG or WebP, up to 6 MB. This image will be visible on your wedding website when saved.</p>
                {reference && <><label className="block space-y-2 text-sm"><span>Reference description</span><input maxLength={240} value={value.referenceCaption || ''} onChange={event => onChange({ ...value, referenceCaption: event.target.value })} placeholder="e.g. Sage linen and ivory embroidery" className="min-h-11 w-full rounded-xl border border-border px-3" /></label><button type="button" onClick={onRemove} className="min-h-11 text-sm underline underline-offset-4">Remove reference</button></>}
            </div>
        </div>
    </details>;
}
