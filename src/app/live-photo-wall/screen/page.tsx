import type { Metadata } from 'next';
import VenueScreen from './VenueScreen';

export const metadata: Metadata = {
    title: 'Reception screen',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default function ScreenPage() {
    return <VenueScreen />;
}
