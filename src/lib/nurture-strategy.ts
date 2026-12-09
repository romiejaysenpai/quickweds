export type NurtureStage = 'publish' | 'guests' | 'seating' | 'wedding-day' | 'photos' | 'planning';
export type NurtureContext = { weddingId?: string; published?: boolean; weddingDate?: string | null; guests?: number; guestLimit?: number | null; tables?: number; photos?: number; photoLimit?: number | null; recentFeature?: string | null };
export function selectNurtureStage(context: NurtureContext, now = Date.now()): NurtureStage | null {
    const date = context.weddingDate ? Date.parse(context.weddingDate) : NaN;
    const days = Number.isFinite(date) ? Math.ceil((date - now) / 86400000) : null;
    if (days !== null && days < -1) return null;
    if (!context.weddingId || !context.published) return 'publish';
    if ((context.photos || 0) >= (context.photoLimit || Infinity) * 0.8) return 'photos';
    if (days !== null && days >= -1 && days <= 30) return 'wedding-day';
    if ((context.tables || 0) >= 2 || context.recentFeature === 'seating') return 'seating';
    if ((context.guests || 0) >= (context.guestLimit || Infinity) * 0.8) return 'guests';
    if (context.recentFeature === 'photos') return 'photos';
    return 'planning';
}
export const NURTURE_COPY: Record<NurtureStage, { subject: string; heading: string; body: string[]; benefits: string[]; cta: string; tab?: string }> = {
    publish: { subject: 'One small step closer to sharing your wedding', heading: 'Give your guests one beautiful place to start', body: ['Add your date, venue and RSVP details, then publish your Free wedding website when you are ready.', 'Your Free plan is a useful place to begin. You can explore Pro designs and tools before deciding whether to upgrade.'], benefits: ['Publish your wedding website for free', 'Collect RSVPs and start your checklist'], cta: 'Continue my wedding website' },
    guests: { subject: 'Make room for everyone on your wedding list', heading: 'A growing guest list can still feel manageable', body: ['Your invitation list is growing. Pro gives you more room for the people you want beside you and tools to keep the replies organized.', 'Review your pending RSVPs, plan your follow-up, and keep guest details together as your plans take shape.'], benefits: ['Expanded planned-guest capacity', 'Advanced RSVP management and email reminders'], cta: 'Explore Pro for my guest list', tab: 'guests' },
    seating: { subject: 'Turn your seating plan into a calmer arrival', heading: 'Help every guest find their place', body: ['You have started arranging the room. Pro helps you carry that work through to guest arrival, with expanded seating tables, QR guest passes and a seat finder.', 'Preview the tools with sample data before upgrading. Your current tables and guest details stay in place.'], benefits: ['Expanded seating tables', 'QR guest passes and QR seat finder'], cta: 'Preview Pro seating tools', tab: 'seating' },
    'wedding-day': { subject: 'Bring your wedding-day details together', heading: 'Less searching. More time to celebrate.', body: ['As your wedding gets closer, give the people helping you one place to find the details they need.', 'Pro brings Wedding Day Mode, guest check-in tools and QR seat finding into your existing planning workspace.'], benefits: ['Wedding Day Mode for the busy day', 'QR passes and seat finding for smoother arrivals'], cta: 'Explore Wedding Day Mode', tab: 'seating' },
    photos: { subject: 'Leave room for more wedding memories', heading: 'Keep the little moments guests capture', body: ['Your guests are adding to your wedding story. Pro expands your guest photo capacity so there is more room for the moments you did not see yourself.', 'Your existing photos remain safe in your collection when you upgrade.'], benefits: ['Expanded guest photo storage', 'Keep guest memories together in your wedding workspace'], cta: 'Explore Pro photo storage', tab: 'photos' },
    planning: { subject: 'See what Pro can take off your planning list', heading: 'Your next step, with a little more breathing room', body: ['As your plans grow, Pro brings expanded guest and seating capacity, all wedding templates, and branding removal into the workspace you already know.', 'Explore a sample first. Upgrade when the tools are useful for your wedding.'], benefits: ['All templates and QuickWeds branding removal', 'Expanded capacity and tools for the weeks ahead'], cta: 'Preview what Pro adds' },
};
