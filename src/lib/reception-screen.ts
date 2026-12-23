export const qrLabels = {
    none: 'No QR code',
    website: 'Wedding website',
    photos: 'Share a photo',
    wishes: 'Sign the guest book',
    seats: 'Find your seat',
} as const;

export type ReceptionQR = keyof typeof qrLabels;
export const durations = [0, 60, 120, 180, 300] as const;
export const screens = {
    welcome: ['Welcome', 'Welcome to our wedding', 'We’re so glad you’re here. Settle in and celebrate with us!', 'website', 0],
    seats: ['Find seats', 'Find your table', 'Scan the code and look up your seat. Have your invitation handy.', 'seats', 0],
    photos: ['Guest photos', 'Through your eyes', 'Scan, choose a photo and swipe up to send. Tick the screen box if we may show it tonight.', 'photos', 0],
    wishes: ['Wishes wall', 'A wish for the couple', 'Leave a memory, a blessing or your best advice for our first year together.', 'wishes', 0],
    program: ['Program', 'Tonight’s program', 'Welcome drinks\nDinner and toasts\nFirst dance\nDancing for everyone', 'none', 0],
    notice: ['Announcement', 'A little announcement', 'Please take your seats. We’re about to welcome the newlyweds!', 'none', 0],
    group: ['Group photo', 'Family photo time', 'Immediate family, please join us by the stage for a photo. Friends, you’re up next!', 'none', 0],
    dinner: ['Dinner call', 'Dinner is served', 'Tables 1 to 3, please join the buffet. We’ll call the next tables shortly.', 'none', 0],
    table: ['Table selfie', 'The table selfie challenge', 'Gather your table for one creative selfie. Send it before time runs out and let the couple pick a favorite!', 'photos', 60],
    hunt: ['Photo hunt', 'I spy with my camera', 'Find a big laugh, a toast or two people dancing. Snap one moment and share it with us!', 'photos', 120],
    shoe: ['Shoe game', 'Who is more likely to…', 'Sit back to back and swap one shoe. When the host asks a question, raise the shoe of the person you pick.', 'none', 0],
    trivia: ['Trivia', 'How well do you know us?', 'Where did we first meet? Agree on one answer per table. Raise your hand when your team is ready!', 'none', 60],
    toast: ['Toast', 'Raise a glass', 'Join us in a toast to the people who made today possible. Send a heart as we cheer!', 'photos', 0],
    dance: ['Dance floor', 'Let’s dance!', 'The dance floor is open. Grab a friend and show us your best moves!', 'none', 0],
    thanks: ['Thank you', 'Thank you for celebrating', 'You made this day unforgettable. Share a favorite photo before you go. Travel safely!', 'photos', 0],
} as const satisfies Record<string, readonly [string, string, string, ReceptionQR, number]>;

export type ScreenKind = keyof typeof screens;
export type ScreenDraft = {
    kind: ScreenKind;
    title: string;
    message: string;
    qr: ReceptionQR;
    seconds: typeof durations[number];
    wishIds: string[];
};
export type SavedScreen = ScreenDraft & { endsAt: string | null };
export type Wish = { guest_name: string; message: string };
export type ScreenDisplay = Omit<SavedScreen, 'wishIds'> & { path: string | null; wishes: Wish[] };

export function screenPreset(kind: ScreenKind): ScreenDraft {
    const [, title, message, qr, seconds] = screens[kind];
    return { kind, title, message, qr, seconds, wishIds: [] };
}

export function screenPath(qr: ReceptionQR, id: string, code?: string | null, seatToken?: string | null) {
    const base = '/w/' + encodeURIComponent(id);
    switch (qr) {
        case 'website': return base;
        case 'photos': return code ? base + '/photos?code=' + encodeURIComponent(code) : null;
        case 'seats': return seatToken ? base + '/seat-finder?token=' + encodeURIComponent(seatToken) : null;
        case 'wishes': return base + '/wishes';
        default: return null;
    }
}
