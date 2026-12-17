'use client';

import { ImageIcon, X } from 'lucide-react';

export default function VenuePhotoUpload({ label, photos, onChange, onRemove }: {
  label: string; photos: string[];
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: (index: number) => void;
}) {
  return <div className="space-y-3 rounded-2xl border border-border bg-white/70 p-4">
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-widest text-text-secondary">{label} photos</p>
      <p className="mt-1 text-xs text-text-secondary/70">Optional. Only your uploaded photos appear on your wedding page.</p>
    </div><span className="shrink-0 whitespace-nowrap text-[10px] font-black uppercase tracking-widest text-primary">{photos.length} {photos.length === 1 ? 'Photo' : 'Photos'}</span></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {photos.map((src, index) => <div key={`${src}-${index}`} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-neutral">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} className="h-full w-full object-cover" alt={`${label} venue preview ${index + 1}`} />
        <button type="button" aria-label={`Remove ${label.toLowerCase()} photo ${index + 1}`} onClick={() => onRemove(index)} className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-lg hover:bg-red-500"><X className="h-4 w-4" /></button>
      </div>)}
      <label className="relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-primary/25 bg-neutral hover:bg-primary/5">
        <ImageIcon className="h-6 w-6 text-primary/40" /><span className="mt-2 text-[10px] font-bold uppercase tracking-widest text-text-secondary">Add Photos</span>
        <input aria-label={`${label} photos`} type="file" multiple accept="image/*" onChange={onChange} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  </div>;
}
