import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { MonitorPlay } from 'lucide-react';
import Rehearsal from './Rehearsal';
import { resolveWallWebsite } from '@/lib/photo-wall-website';

export const metadata: Metadata = {
    title: 'Live wedding photo wall and rehearsal',
    description: 'Try a wedding reception slideshow with sample photos. Guests scan a QR card and the host picks the moments to share on screen.',
    alternates: { canonical: '/live-photo-wall' },
};

export default function LivePhotoWallPage() {
    return (
        <main className="min-h-screen bg-[#FFF8F9] px-4 pb-14 text-foreground sm:px-8">
            <div className="mx-auto max-w-6xl">
                <header className="flex items-center justify-between gap-3 border-b border-border py-4">
                    <Link href="/" className="min-w-0">
                        <Image src="/logo.png" alt="QuickWeds" width={180} height={64} className="h-8 w-auto object-contain" />
                    </Link>
                    <Link className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-text-secondary hover:border-primary" href="/live-photo-wall/screen">
                        <MonitorPlay size={18} /> Pair a screen
                    </Link>
                </header>
                <div className="py-6 text-center sm:py-8">
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-text-secondary">Wedding Day · Free rehearsal</p>
                    <h1 className="mt-2 font-serif text-3xl font-bold sm:text-5xl">Live Photo Wall</h1>
                    <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-text-secondary sm:text-base">
                        Try a slideshow, welcome guests with a QR code, or start a game. Rehearse with sample photos and wishes.
                    </p>
                </div>
                <Rehearsal website={resolveWallWebsite({ template: 'watercolor-meadow', template_style: 'reference-05',
                    font_style: 'Calligraphy', motif_color: '#54683e', section_title_font_style: 'romantic-script' })} />
                <section className="mt-8 flex flex-wrap items-center justify-between gap-5 border-t border-border pt-7">
                    <div className="max-w-2xl">
                        <h2 className="font-serif text-2xl font-bold">Ready for the reception?</h2>
                        <p className="mt-2 text-sm leading-6 text-text-secondary">Open Wedding Day → Live Photo Wall with Planner Pro. Bring a connected laptop, a projector or TV and a phone for the host. Test your QR code and venue Wi-Fi before guests arrive.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <Link href="/user-guide/live-photo-wall" className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">Read the setup guide</Link>
                        <Link href="/dashboard" className="rounded-xl bg-foreground px-6 py-3 text-sm font-bold text-white">Open my weddings</Link>
                    </div>
                </section>
            </div>
        </main>
    );
}
