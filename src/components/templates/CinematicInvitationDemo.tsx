'use client';

import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { hasSupplementalLayout, signatureLayout } from '@/lib/signature-layout';
import PublicTemplatePreview from './PublicTemplatePreview';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import { CINEMATIC_INVITATIONS } from '@/lib/cinematic-invitations';
import { serializeDressCodeValue } from '@/lib/dress-code';
import { makeTemplateReviewWedding } from '@/lib/template-review';
import sourceSamples from '@/lib/source-invitation-samples.json';
import type { Wedding } from '@/types/wedding';
import { renderWeddingTemplate } from './TemplateRenderer';

const InvitationsStudio = dynamic(() => import('./InvitationsStudioTemplate'), { ssr: false });
const portraits = ['/templates/cinematic/assets/f90fba07163e0ff8.jpg', '/templates/cinematic/assets/f702e35787cb30f5.jpg', '/templates/cinematic/assets/428a47815ea493be.jpg'];
const emeraldPhotos = ['/templates/cinematic/assets/97a23e33d3e033ee.jpg', '/templates/cinematic/assets/7d863d2902445627.jpg', '/templates/cinematic/assets/2fa877d8cae6d65d.jpg'];

// Match the original sample palettes in the shared QuickWeds attire cards.
// These examples are only used on catalog routes, never for saved weddings.
const signatureAttire: Record<string, [string, string, ...string[]]> = {
  'istudio-lustre': ['Black tie optional', '#BDBFC6', '#E4C7CF', '#C3CFE0', '#E4E3E5', '#D8C9C4'],
  'istudio-verona': ['Elegant attire', '#E8D6BE', '#D3B896', '#A6ADA1', '#5E6A5C'],
  'istudio-cygne': ['Evening attire', '#F4F1EA', '#C6D8EA', '#9FB8D0', '#B9C2C9', '#3A5878'],
  'istudio-lago': ['Formal attire', '#D9C3A5', '#C09A5E', '#7E93A8', '#D6D6D2'],
  'istudio-sienna': ['Soft neutrals', '#EBE6DD', '#F7EAEB', '#E6CECE', '#A4B1B8', '#CDD5D5'],
  'istudio-peony': ['Black and beige', '#E6DAC8', '#191817'],
  'istudio-rideau-save-the-date': ['Black tie', '#321423', '#771E29', '#C9A263', '#FFF1D1'],
  'istudio-dentelle-save-the-date': ['Formal attire', '#D3AEB0', '#BDC4CC', '#ECD8D7', '#AAB6A0'],
};

function signatureDemoDressCode(slug: string) {
  if (!signatureAttire[slug]) return '';
  const [attire, ...colors] = signatureAttire[slug];
  return serializeDressCodeValue({
    sponsors: { attire: 'Formal wear', color: colors[0], colors: [colors[0]] },
    guests: { attire, color: colors[1], colors: colors.slice(1) },
  });
}

export function cinematicDemoWedding(slug: string): Wedding {
  const design = CINEMATIC_INVITATIONS.find(item => item.slug === slug)!;
  const samplePhotos = slug === 'emerald-lace' || slug === 'blue-hour' ? emeraldPhotos : portraits;
  const cover = slug === 'blue-hour' || slug === 'paper-studio' ? samplePhotos[1] : portraits[0];
  const base = makeTemplateReviewWedding(design.templateId, design.id, { photos: true });
  const sourceSample = (sourceSamples as Record<string, Partial<Wedding>>)[slug];
  if (sourceSample) return { ...base, ...sourceSample, id: 'preview', motif_color: design.accent, font_style: design.fontStyle, section_title_font_style: 'default' };
  const data = slug === 'wisteria' ? { bride_name: 'Olivia', groom_name: 'James', wedding_date: '2027-07-13', wedding_time: '5:00 PM', venue_name: 'Villa Belvedere', venue_address: 'Florence, Italy' }
    : slug === 'amalfi' ? { bride_name: 'Sofia', groom_name: 'Marco', wedding_date: '2027-06-19', wedding_time: '5:30 PM', venue_name: 'Villa Le Agavi', venue_address: 'Positano, Amalfi Coast' }
      : slug === 'emerald-lace' ? { bride_name: 'Valeria', groom_name: 'Alexander', wedding_date: '2027-09-25', wedding_time: '4:00 PM', venue_name: 'Chiesa di Santa Maria', venue_address: 'Bellagio, Lake Como, Italy' }
      : { bride_name: design.demoNames?.[0] || 'Olivia', groom_name: design.demoNames?.[1] || 'James', wedding_date: '2027-06-12', wedding_time: '4:00 PM', venue_name: 'Villa Belvedere', venue_address: 'Florence, Italy' };
  const palette = design.demoPalette || (slug === 'emerald-lace' ? ['#2F3D2C', '#A4B49A', '#737A46', '#DFCFAA', '#69503D'] : slug === 'amalfi' ? ['#DCC875', '#A4B49A', '#A8C7E0', '#D7B9AD'] : ['#7A6898', '#A9B79C', '#D9C89E', '#D8BFCC']);
  const attire = { attire: slug === 'amalfi' ? 'Black tie' : 'Formal Attire', color: palette[0], colors: palette, notes: 'Elegant evening wear in our wedding colours. Please choose comfortable shoes for the celebration.' };
  return { ...base, ...data, id: 'preview', motif_color: design.accent, font_style: design.fontStyle,
    logo_initials: '', hero_image: cover, couple_photo: cover, gallery_images: samplePhotos,
    maps_link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.venue_name + ', ' + data.venue_address)}`,
    reception_venue_name: 'Villa Aurora', reception_venue_address: 'Bellagio, Italy',
    reception_maps_link: 'https://www.google.com/maps/search/?api=1&query=Bellagio+Italy',
    story: 'A summer evening by the sea became a conversation neither of us wanted to end.\nThrough shared adventures and ordinary afternoons, we found a home in each other.\nNow we look forward to celebrating our next chapter with the people we love.',
    quote: 'Together is our favourite place to be.',
    dress_code: design.renderer === 'istudio' ? signatureDemoDressCode(slug)
      : JSON.stringify({ v: 3, sponsors: attire, guests: attire, bridesmaids: { ...attire, attire: 'Long or midi dress' }, groomsmen: { ...attire, attire: 'Suit, tie optional' } }),
    program_timeline: '4:00 PM - Guests arrive | Welcome drinks in the garden\n5:00 PM - Ceremony | Together with our families\n6:30 PM - Aperitivo | Drinks and conversation\n8:00 PM - Dinner | An evening around the table\n10:30 PM - Dancing | Our first dance and yours',
    gift_bank: 'Sample bank', gift_account_name: `${data.bride_name} & ${data.groom_name}`, gift_account_number: 'DEMO · NOT A REAL ACCOUNT',
    contact_person: ['passport-to-always','the-vow-gazette','confetti-post'].includes(slug) ? 'Sophie · Sample coordinator\n+1 555 010 0200\ncoordinator@example.test' : 'Sophie · Sample wedding coordinator', rsvp_search_guest_list: false,
    faq_items: design.renderer === 'canva' && !['passport-to-always','the-vow-gazette','confetti-post'].includes(slug) ? [] : [
      ...(design.renderer === 'expanded' ? [
        { question: 'Story moments', answer: '2022 | The first hello | A summer evening together\n2024 | Side by side | A home and a thousand shared adventures\n2026 | The question | The easiest yes' },
        { question: 'Traditions', answer: 'Something old | A treasured piece of family history.\nSomething new | The beginning of our next chapter together.\nSomething borrowed | A little kindness shared by someone we love.\nSomething blue | A ribbon in the colours of our day.' },
        { question: 'Recovery day', answer: 'Join us for a relaxed brunch the following morning.' },
      ] : []),
      { question: 'Menu', answer: 'Aperitivo | Seasonal crostini | With a glass of Prosecco\nPrimo | Truffle risotto | Freshly grated parmesan\nSecondo | Roasted seasonal vegetables | Garden herbs\nDolce | Our wedding cake | Fresh berries' },
      { question: 'Transport', answer: 'A guest coach will depart from the town square at 4:00 PM. Return transport will be available after the celebration.' },
      { question: 'Welcome event', answer: 'Join us for a relaxed evening of drinks and sea views before the wedding.' },
      { question: 'Welcome date', answer: 'Friday, 18 June' }, { question: 'Welcome venue', answer: 'Terrazza dei Limoni' }, { question: 'Welcome address', answer: 'Positano' }, { question: 'Welcome time', answer: '8:00 PM' },
      { question: 'Venue note', answer: 'A garden ceremony with views of the sea, followed by dinner and dancing under the stars.' },
      { question: 'Accommodation', answer: 'Hotel Le Sirene | Guest rate available | Positano | https://www.google.com/maps/search/?api=1&query=Positano\nCasa Marina | Contact the hotel | Positano | https://www.google.com/maps/search/?api=1&query=Positano' },
      { question: 'Photo captions', answer: 'The day we met\nOur first trip\nThe proposal' }, { question: 'Reception time', answer: '5:30 PM' },
      ...(slug === 'emerald-lace' ? [{ question: 'When should I arrive?', answer: 'Please arrive thirty minutes before the ceremony.' }, { question: 'What should I wear?', answer: 'We look forward to seeing you in formal evening attire.' }, { question: 'Is this a real wedding?', answer: 'This is a QuickWeds sample. No RSVP is sent from this preview.' }] : []),
    ],
  };
}

export default function CinematicInvitationDemo({ slug }: { slug: string }) {
  if (hasSupplementalLayout('cinematic-' + slug)) return <Suspense><SupplementalDemo slug={slug} /></Suspense>;
  return <InvitationDemo slug={slug} />;
}

function SupplementalDemo({ slug }: { slug: string }) {
  const params = useSearchParams();
  return <InvitationDemo slug={slug} supplemental={params?.get('layout') === 'full'} />;
}

function InvitationDemo({ slug, supplemental = false }: { slug: string; supplemental?: boolean }) {
  const wedding = cinematicDemoWedding(slug);
  const design = CINEMATIC_INVITATIONS.find(item => item.slug === slug);
  if (!design) return null;
  const layout = design.renderer === 'istudio' ? signatureLayout(design) : undefined;
  const switchLayout = layout?.short && (layout.compact && !supplemental
    ? { href: layout.sample, label: 'Full invitation →' }
    : { href: '/preview/cinematic/' + layout.short.slug, label: 'Save the date →' });
  return <PublicTemplatePreview templateId={design.templateId} style={design.id} name={supplemental ? design.name.replace(/ Save the Date$/, '') : design.name}
    fullBleed={design.renderer === 'istudio'} switchLayout={switchLayout} supplemental={supplemental}>
    <WeddingFontProvider fontStyle={wedding.font_style}><div className="wedding-page">
      {design.renderer === 'istudio'
        ? <InvitationsStudio key={slug + supplemental} wedding={wedding} gallery={[]} isExpired={false} sample fullSample={supplemental} />
        : renderWeddingTemplate({ wedding, gallery: wedding.gallery_images as string[], isExpired: false })}
    </div></WeddingFontProvider>
  </PublicTemplatePreview>;
}
