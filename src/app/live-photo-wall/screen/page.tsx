import type { Metadata } from 'next';
import VenueScreen from './VenueScreen';

export const metadata: Metadata = {
    title: 'Reception screen',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

// As on the RSVP management page, clear the fragment before hydration and analytics.
// A GET from a message preview never receives the pairing code.
const capture = `if(location.hash.startsWith('#pair=')){window.__quickwedsScreenPair=location.hash;history.replaceState(history.state,'',location.pathname+location.search);}`;

export default function ScreenPage() {
    return <><script dangerouslySetInnerHTML={{ __html: capture }} /><VenueScreen /></>;
}
