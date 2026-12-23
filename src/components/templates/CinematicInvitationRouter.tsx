'use client';

import dynamic from 'next/dynamic';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
const Original = dynamic(() => import('./CinematicInvitationTemplate'));
const Expanded = dynamic(() => import('./PixaroInvitationTemplate'));
const Canva = dynamic(() => import('./CanvaWeddingTemplate'));
const World = dynamic(() => import('./CinematicWorldTemplate'));
const Editorial = dynamic(() => import('./EditorialCinematicTemplate'));
const InvitationsStudio = dynamic(() => import('./InvitationsStudioTemplate'));

export default function CinematicInvitationRouter(props: TemplateProps) {
  const design = getCinematicInvitation(props.wedding)!;
  if (design.renderer === 'editorial') return <Editorial key={design.id} {...props} />;
  if (design.renderer === 'istudio') return <InvitationsStudio key={design.id} {...props} />;
  if (design.renderer === 'world') return <World key={design.id} {...props} />;
  if (design.renderer === 'expanded') return <Expanded key={design.id} {...props} />;
  if (design.renderer === 'canva') return <div data-cinematic-invitation={design.slug} onSubmitCapture={props.wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}><Canva {...props} /></div>;
  return <Original {...props} />;
}
