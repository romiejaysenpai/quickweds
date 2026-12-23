import type { Wedding } from '@/types/wedding';
import contracts from './invitation-content-contracts.json';

export const SIGNATURE_LAYOUT_NOTE = 'Signature invitation layout';
export const INVITATION_CONTENT_REVISION = '2026-12-04-visible-content-2';

/** Personal photo slots never fall back to reference portraits or template artwork. */
export function getInvitationCouplePhoto(wedding: Pick<Wedding, 'couple_photo' | 'hero_image' | 'is_thank_you_mode' | 'show_photos_in_thank_you_mode'>, gallery: readonly string[] = []): string | undefined {
  if (wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false) return undefined;
  return [wedding.couple_photo, wedding.hero_image, ...gallery].find(source => typeof source === 'string' && source.trim())?.trim();
}
export type InvitationContentContract = { id: string; templateId: string; format: 'invitation' | 'save-the-date'; renderer: string; sections: string[]; bindings: string[]; bindingScopes?: Record<string, string[][]>; photoSlots: number };
export const INVITATION_CONTENT_CONTRACTS = contracts as InvitationContentContract[];
export const getInvitationContentContract = (id: string, template?: string) => INVITATION_CONTENT_CONTRACTS.find(item => item.id === id && (!template || item.templateId === template));

/** Labelled builder fields share the existing guest-information storage. These are not FAQs. */
export function isInvitationContentNote(question: string): boolean {
  if (question.trim().toLowerCase() === SIGNATURE_LAYOUT_NOTE.toLowerCase()) return true;
  return /^(menu|transport|travel|accommodation|welcome event|welcome date|welcome venue|welcome address|welcome time|venue note|gift note|bank code|photo captions|attire guidance|reception time|guest group|invitation wording|welcome message|story moments|traditions|drink choices|day.after event|recovery day|public phone|ceremony photos)$/i.test(question.trim());
}
export function invitationNotes(wedding: Pick<Wedding, 'faq_items'>): Record<string, string> {
  try {
    const items: unknown = typeof wedding.faq_items === 'string' ? JSON.parse(wedding.faq_items) : wedding.faq_items;
    return Object.fromEntries((Array.isArray(items) ? [...items].reverse() : []).flatMap(item => item && typeof item.question === 'string' && typeof item.answer === 'string' ? [[item.question.trim().toLowerCase(), item.answer.trim()]] : []));
  } catch { return {}; }
}
export function invitationInitials(wedding: Pick<Wedding, 'logo_initials' | 'bride_name' | 'groom_name'>): [string, string] {
  const custom = Array.from((wedding.logo_initials || '').replace(/[\s+&]/g, ''));
  return custom.length ? [custom[0], custom.slice(1).join('')] : [wedding.bride_name.trim()[0] || '', wedding.groom_name.trim()[0] || ''];
}
