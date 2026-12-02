'use client';

import { DEFAULT_DECORATION_SETTINGS, type DecorationSettings } from '@/lib/decoration-settings';

export default function DecorationControls({ value, onChange }: { value: DecorationSettings; onChange: (value: DecorationSettings) => void }) {
    return <fieldset className="mt-5 space-y-4 rounded-2xl border border-border bg-white p-4">
        <legend className="px-2 text-sm font-semibold">Fine-tune shared ornaments</legend>
        <label className="block space-y-2 text-sm"><span>Ornament size: {value.size}%</span><input type="range" min={60} max={140} step={5} value={value.size} onChange={event => onChange({ ...value, size: Number(event.target.value) })} className="block min-h-11 w-full" /></label>
        <label className="block space-y-2 text-sm"><span>Ornament opacity: {value.opacity}%</span><input type="range" min={0} max={100} step={5} value={value.opacity} onChange={event => onChange({ ...value, opacity: Number(event.target.value) })} className="block min-h-11 w-full" /></label>
        <label className="block space-y-2 text-sm"><span>Corner placement</span><select value={value.placement} onChange={event => onChange({ ...value, placement: event.target.value as DecorationSettings['placement'] })} className="min-h-11 w-full rounded-xl border border-border bg-white p-3"><option value="template">Template default</option><option value="top-right">Top right only</option><option value="bottom-left">Bottom left only</option><option value="both-corners">Both corners</option></select></label>
        <p className="text-xs leading-5 text-text-secondary">Adjusts shared section crests, dividers and page accents. Painted artwork within a template keeps its original composition.</p>
        <button type="button" onClick={() => onChange({ ...DEFAULT_DECORATION_SETTINGS })} className="min-h-11 text-sm underline underline-offset-4">Reset to template default</button>
    </fieldset>;
}
