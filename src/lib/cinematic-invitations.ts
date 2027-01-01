import { IMMERSIVE_INVITATIONS } from './immersive-invitations';
import type { Wedding } from '@/types/wedding';
import framerDesigns from './pixaro-framer-designs.json';
import canvaDesigns from './pixaro-canva-designs.json';
import editorialDesigns from './editorial-cinematic-designs.json';
import istudioDesigns from './istudio-designs.json';
import worldDesigns from './cinematic-world-designs.json';

export type CinematicInvitation = {
  id: string; slug: string; name: string; templateId: string; accent: string; paper: string;
  fontStyle: string; titleFontStyle: string; source: string; description: string;
  renderer?: 'expanded' | 'canva' | 'world' | 'editorial' | 'studio' | 'immersive' | 'istudio'; format?: 'invitation' | 'save-the-date'; family?: string;
  preview?: string; demoNames?: string[]; demoPalette?: string[];
  capabilities?: string[];
};

export const CINEMATIC_INVITATIONS: readonly CinematicInvitation[] = [
  { id: 'cinematic-wisteria', slug: 'wisteria', name: 'Wisteria', templateId: 'classic', accent: '#7A6898', paper: '#FAF7F3', fontStyle: 'Paris', titleFontStyle: 'romantic-script', source: 'https://wisteria-invitation.framer.website/', description: 'Embossed ivory doors open into a lilac conservatory with drifting butterflies.' },
  { id: 'cinematic-amalfi', slug: 'amalfi', name: 'Amalfi', templateId: 'riviera', accent: '#5A6234', paper: '#F8F3E7', fontStyle: 'Traditional', titleFontStyle: 'default', source: 'https://amalfi-invitation.framer.website/', description: 'A linen bow opens onto a painted Mediterranean coast and deckled stationery.' },
  { id: 'cinematic-emerald-lace', slug: 'emerald-lace', name: 'Emerald Lace', templateId: 'royal', accent: '#2F3D2C', paper: '#F6F1E3', fontStyle: 'PremiumScript', titleFontStyle: 'romantic-script', source: 'https://emerald-lace-invitation.framer.website/', description: 'Light the chandelier above emerald velvet, scalloped paper and gold details.' },
  { id: 'cinematic-blue-hour', slug: 'blue-hour', name: 'Blue Hour', templateId: 'cinematic', renderer: 'studio', accent: '#30496C', paper: '#F2F5FA', fontStyle: 'Traditional', titleFontStyle: 'default', source: '/preview/cinematic/blue-hour', description: 'A full-screen portrait fades into midnight blue beneath sweeping ivory names.', demoNames: ['Elise', 'Theo'] },
  { id: 'cinematic-paper-studio', slug: 'paper-studio', name: 'Paper Studio', templateId: 'minimal', renderer: 'studio', accent: '#AF3219', paper: '#FFF5E7', fontStyle: 'Modern', titleFontStyle: 'default', source: '/preview/cinematic/paper-studio', description: 'Bold type, a vermilion date and a portrait laid out like a modern art print.', demoNames: ['Mia', 'Luca'] },
  { id: 'cinematic-cinema-club', slug: 'cinema-club', name: 'Cinema Club', templateId: 'film', renderer: 'studio', accent: '#485132', paper: '#F6F3E6', fontStyle: 'Traditional', titleFontStyle: 'default', source: '/preview/cinematic/cinema-club', description: 'An olive and champagne title card with italic lettering and a widescreen photo strip.', demoNames: ['Clara', 'Hugo'] },
  ...IMMERSIVE_INVITATIONS,
  ...framerDesigns as CinematicInvitation[],
  ...canvaDesigns as CinematicInvitation[],
  ...editorialDesigns as CinematicInvitation[],
  ...istudioDesigns as CinematicInvitation[],
  ...worldDesigns as CinematicInvitation[],
];

export function getCinematicInvitation(wedding: Pick<Wedding, 'template' | 'template_style'>) {
  return CINEMATIC_INVITATIONS.find(design => design.id === wedding.template_style && design.templateId === wedding.template);
}

/** Presentation data contains trusted local artwork, never a script or user HTML. */
export type CinematicNode = string | {
  tag: string; uid: number; className?: string; attrs: Record<string, string>;
  style: Record<string, string>; children: CinematicNode[];
};
