'use client';

import dynamic from 'next/dynamic';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
const Source = dynamic(() => import('./SourceCinematicInvitation'));
const Immersive = dynamic(() => import('./ImmersiveInvitation'));
const Studio = dynamic(() => import('./StudioInvitation'));
const Original = dynamic(() => import('./CinematicInvitationTemplate'));
const Expanded = dynamic(() => import('./PixaroInvitationTemplate'));
const Canva = dynamic(() => import('./CanvaWeddingTemplate'));
const World = dynamic(() => import('./CinematicWorldTemplate'));
const Editorial = dynamic(() => import('./EditorialCinematicTemplate'));
const InvitationsStudio = dynamic(() => import('./InvitationsStudioTemplate'));

export default function CinematicInvitationRouter(props: TemplateProps) {
  const design = getCinematicInvitation(props.wedding)!;
  if (['cinematic-passport-to-always', 'cinematic-the-vow-gazette', 'cinematic-confetti-post'].includes(design.id)) return <Canva {...props} />;
  if (['moonlit-fable','velvet-coronation','candlelight-passage','firefly-vows','azure-reverie'].includes(design.slug)) return <Source key={design.id} {...props} />;
  if (design.renderer === 'immersive') return <Immersive key={design.id} {...props} />;
  if (design.renderer === 'studio') return <Studio key={design.id} {...props} />;
  if (design.renderer === 'editorial') return <Editorial key={design.id} {...props} />;
  if (design.renderer === 'istudio') return <InvitationsStudio key={design.id} {...props} />;
  if (design.renderer === 'world') return <World key={design.id} {...props} />;
  if (design.renderer === 'expanded') return <Expanded key={design.id} {...props} />;
  if (design.renderer === 'canva') return <div data-cinematic-invitation={design.slug} onSubmitCapture={props.wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}><Canva {...props} /></div>;
  return <Original {...props} />;
}
