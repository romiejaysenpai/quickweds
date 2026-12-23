import { CINEMATIC_INVITATIONS, type CinematicInvitation } from './cinematic-invitations';
import { SIGNATURE_LAYOUT_NOTE } from './invitation-content';
import { setVenueNote, venueNote } from './wedding-venues';

export const hasSupplementalLayout = (id?: string | null) =>
  id === 'cinematic-istudio-rideau-save-the-date' || id === 'cinematic-istudio-dentelle-save-the-date';

export function signatureLayout(design: CinematicInvitation, notes?: unknown) {
  const family = CINEMATIC_INVITATIONS.filter(item => item.renderer === 'istudio' &&
    item.templateId === design.templateId && item.family === design.family);
  const short = family.find(item => item.format === 'save-the-date');
  const full = family.find(item => item.format === 'invitation') || design;
  const supplemental = hasSupplementalLayout(design.id);
  const compact = design.format === 'save-the-date' && !(supplemental && venueNote(notes, SIGNATURE_LAYOUT_NOTE) === design.id);
  return { short, full, compact, supplemental, sample: '/preview/cinematic/' + full.slug + (supplemental ? '?layout=full' : '') };
}

export function setSignatureLayout(notes: { question: string; answer: string }[], id: string, full: boolean) {
  if (!hasSupplementalLayout(id)) return notes;
  if (full) return setVenueNote(notes, SIGNATURE_LAYOUT_NOTE, id);
  return notes.filter(item => item.question?.trim().toLowerCase() !== SIGNATURE_LAYOUT_NOTE.toLowerCase());
}

// Keep the existing validated template-use URL intact through sign-in. Carry
// only an explicit, short-lived selection in this tab, never a wedding draft.
const selectionKey = 'quickweds-signature-full-selection';
export function rememberSignatureSelection(id: string, full: boolean) {
  try {
    if (full && hasSupplementalLayout(id)) {
      sessionStorage.setItem(selectionKey, JSON.stringify({ id, expires: Date.now() + 30 * 60_000 }));
    } else sessionStorage.removeItem(selectionKey);
  } catch { /* The editor still offers both layouts if storage is unavailable. */ }
}

export function consumeSignatureSelection(id?: string | null) {
  try {
    const saved = sessionStorage.getItem(selectionKey);
    sessionStorage.removeItem(selectionKey);
    if (!saved || !hasSupplementalLayout(id)) return false;
    const item = JSON.parse(saved);
    return item?.id === id && Number.isFinite(item.expires) && item.expires > Date.now();
  } catch { return false; }
}
