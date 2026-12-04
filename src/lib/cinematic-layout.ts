/** Content slots in the pinned presentation manifests. Artwork and layout stay independent of wedding data. */
export const cinematicBindings: Record<string, Record<number, string>> = {
  wisteria: {
    16: 'dateNumeric', 18: 'bride', 20: 'groom', 21: 'invitation', 22: 'venue', 36: 'monogram',
    63: 'welcome', 169: 'venue', 170: 'address', 171: 'dateTime', 233: 'attire', 234: 'attireNotes',
    245: 'giftNote', 249: 'accountName', 251: 'bankLabel', 252: 'account', 255: 'names', 265: 'transport',
    281: 'quote', 308: 'deadline', 340: 'contact', 337: 'contactIntro', 345: 'contactNote', 351: 'names', 353: 'dateDots',
  },
  amalfi: {
    9: 'bride', 11: 'groom', 16: 'weekday', 17: 'day', 18: 'month', 19: 'year', 22: 'destination',
    41: 'untilDate', 67: 'names', 176: 'venue', 177: 'destination', 178: 'venueNote', 179: 'fullDate',
    180: 'time', 188: 'fullDate', 270: 'attire', 272: 'attireNotes', 296: 'welcomeDate', 298: 'welcomeVenue',
    299: 'welcomeAddress', 300: 'welcomeNote', 301: 'welcomeTime', 344: 'giftNote', 352: 'accountName',
    354: 'bankLabel', 355: 'account', 358: 'names', 364: 'deadline', 391: 'bride', 393: 'groom', 394: 'date', 395: 'destination',
  },
  'emerald-lace': {
    57: 'bride', 59: 'groom', 60: 'dateNumeric', 61: 'destination', 78: 'brideInitial', 80: 'groomInitial',
    83: 'welcome', 84: 'invitation', 85: 'names', 93: 'month', 94: 'year', 170: 'venue', 171: 'time', 172: 'address',
    178: 'receptionVenue', 179: 'receptionTime', 180: 'receptionAddress', 274: 'dressCode', 275: 'attireNotes',
    283: 'dressLook', 290: 'suitLook', 369: 'giftNote', 373: 'accountName', 376: 'bank', 378: 'bankLabel',
    379: 'account', 383: 'bankCode', 391: 'deadline', 443: 'names', 445: 'dateDestination',
  },
};

export const cinematicSectionIds: Record<string, Record<number, string>> = {
  wisteria: { 59: 'details', 148: 'countdown', 166: 'venue', 174: 'timeline', 205: 'menu', 229: 'attire', 240: 'gift', 258: 'travel', 275: 'photo', 282: 'gallery', 304: 'rsvp', 332: 'contact', 348: 'closing' },
  amalfi: { 38: 'countdown', 57: 'story', 69: 'venue', 185: 'timeline', 267: 'attire', 278: 'welcome', 303: 'stay', 338: 'gift', 360: 'rsvp', 385: 'closing' },
  'emerald-lace': { 73: 'details', 87: 'countdown', 158: 'venue', 183: 'gallery', 215: 'timeline', 268: 'attire', 326: 'faq', 362: 'gift', 386: 'rsvp', 405: 'closing' },
};
