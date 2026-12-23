import { notFound } from 'next/navigation';
import GuestBook from '@/components/wedding/GuestBook';
import { getCachedPublicWedding } from '@/lib/public-wedding';

export default async function ReceptionWishes({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const wedding: Record<string, unknown> | null = await getCachedPublicWedding(id);
    if (!wedding) notFound();
    const names = [wedding.bride_name, wedding.groom_name].filter(name => typeof name === 'string' && name).join(' & ');
    return (
        <main className="min-h-dvh bg-[#fff8f9] text-foreground">
            <h1 className="px-5 pt-8 text-center font-serif text-3xl font-bold wrap-anywhere">{names || 'Wedding wishes'}</h1>
            <GuestBook weddingId={id} reception />
        </main>
    );
}
