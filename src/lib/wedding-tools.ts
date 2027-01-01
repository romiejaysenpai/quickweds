// Shared with the planning guide so every sample uses the same illustrative split.
export const BUDGET_SHARES = [
  { category: 'Venue & catering', percent: 42 },
  { category: 'Photo & video', percent: 14 },
  { category: 'Styling', percent: 11 },
  { category: 'Attire & makeup', percent: 9 },
  { category: 'Coordination, host & music', percent: 8 },
  { category: 'Ceremony, rings & invites', percent: 6 },
  { category: 'Emergency buffer & crew meals', percent: 10 },
] as const;

export const WEDDING_TOOLS = [
  {
    slug: 'wedding-budget-calculator',
    title: 'Wedding Budget Calculator',
    description: 'Split a wedding budget in Philippine pesos across seven categories and see how much you can spend per guest.',
    guide: '/tips/philippines-wedding-budget-breakdown',
    guideLabel: 'Compare sample Philippine wedding budgets',
    cta: '/wedding-budget-planner',
    ctaLabel: 'Explore the budget planner',
    related: 'guest-list-calculator',
    faqs: [
      {
        question: 'How much can we spend per guest on a ₱300,000 wedding?',
        answer: 'With 100 guests, the whole wedding works out to ₱3,000 each. This example sets aside ₱126,000 for the venue and catering together. If the venue costs ₱36,000, that leaves ₱900 per guest for food and drinks.',
      },
      {
        question: 'How should we use the suggested amounts?',
        answer: 'Use the split as a starting point. Collect written quotes that include service fees, check which items appear in more than one package and adjust the remaining categories. Each estimate rounds to whole pesos and the amounts add up to your total.',
      },
    ],
  },
  {
    slug: 'rsvp-wording-generator',
    title: 'RSVP Wording Generator',
    description: 'Write a wedding invitation or a follow-up for Messenger, Viber or text. Choose English or Tagalog and include the number of reserved seats.',
    guide: '/tips/wedding-rsvp-wording',
    guideLabel: 'Read more English and Tagalog RSVP examples',
    cta: '/wedding-rsvp',
    ctaLabel: 'Collect replies online',
    related: 'wedding-qr-code-generator',
    faqs: [
      {
        question: 'How do we politely limit extra guests?',
        answer: 'Name the people invited, then state how many seats you reserved for their group. For example, “Mia and Leo, we’ve saved two seats for you. We have limited space and can only host the guests named on the invitation.”',
      },
      {
        question: 'When should we send a reminder?',
        answer: 'Choose a deadline that leaves time before your caterer needs the final count. Send a private note to guests who haven’t replied a few days before your deadline. Include the wedding date and replace [link] with the RSVP address.',
      },
    ],
  },
  {
    slug: 'wedding-hashtag-generator',
    title: 'Wedding Hashtag Generator',
    description: 'Combine two names or nicknames with an optional year to find a wedding hashtag for your invitations, photo booth and table signs.',
    guide: '/user-guide/photo-sharing',
    guideLabel: 'Read the guest photo sharing guide',
    cta: '/wedding-website-builder',
    ctaLabel: 'Add details to a wedding website',
    related: 'wedding-color-palette',
    faqs: [
      {
        question: 'How can we check if a wedding hashtag is unique?',
        answer: 'Search the exact tag on the platforms your guests use. These ideas are generated from your names without checking other posts. If the tag is busy, add a year or use a nickname and check again.',
      },
      {
        question: 'Where should we display our hashtag?',
        answer: 'Try it at the photo booth or beside the guest book, using capitals to separate words. If you prefer a private album, give guests a separate upload link and ask before anyone posts a photo publicly.',
      },
    ],
  },
  {
    slug: 'wedding-countdown',
    title: 'Wedding Countdown Calculator',
    description: 'Count the calendar days and full weeks left until your wedding. Copy a countdown for a save-the-date or a family group chat.',
    guide: '/tips/12-month-wedding-checklist-philippines',
    guideLabel: 'Read the 12-month wedding checklist',
    cta: '/wedding-checklist',
    ctaLabel: 'Plan tasks on a checklist',
    related: 'wedding-timeline-generator',
    faqs: [
      {
        question: 'Does the countdown include today?',
        answer: 'The count reaches zero on the wedding date. If today is June 1 and the ceremony is June 8, there are seven days left. The tool uses the calendar on your device, so a change in daylight saving time won’t add or remove a day.',
      },
      {
        question: 'What if we are planning from another country?',
        answer: 'Enter the wedding date as it appears on the invitation. A guest in another time zone may see a different number of days near midnight. Write the local date, time and city beside the countdown.',
      },
    ],
  },
  {
    slug: 'guest-list-calculator',
    title: 'Wedding Guest List Calculator',
    description: 'Add adults, children and plus-ones to estimate the number of seats and tables you need. Check the total against your venue capacity.',
    guide: '/tips/wedding-seating-chart-guide',
    guideLabel: 'Read the seating chart guide',
    cta: '/wedding-seating-chart',
    ctaLabel: 'Plan table assignments',
    related: 'wedding-budget-calculator',
    faqs: [
      {
        question: 'How do we count plus-ones and children?',
        answer: 'Count each person once, including the couple if you are using two seats. Put named partners in the adult count and use the extra seats field only for companions you haven’t counted yet. Ask your venue how babies and high chairs affect capacity.',
      },
      {
        question: 'How many tables do we need for 105 guests?',
        answer: 'At ten seats each, you need at least eleven tables. Try six tables of ten and five tables of nine so the last group has company. A separate head table, high chairs and accessible routes can change the layout.',
      },
    ],
  },
  {
    slug: 'wedding-qr-code-generator',
    title: 'Wedding Invitation QR Code Generator',
    description: 'Turn a public wedding website or RSVP link into a downloadable PNG for invitations and signs. The code points straight to your chosen address.',
    guide: '/user-guide/qr-codes-sharing',
    guideLabel: 'Read the QR sharing guide',
    cta: '/wedding-website-builder',
    ctaLabel: 'Create a wedding website',
    related: 'rsvp-wording-generator',
    faqs: [
      {
        question: 'Can we change the link after printing?',
        answer: 'The code stores the address you enter. You can update content at the same address, but changing the destination URL means printing a new code. Use a stable public link and keep personal invitation links off shared signs.',
      },
      {
        question: 'How should we test a printed RSVP code?',
        answer: 'Leave the white border intact. Print a sample at its final size and scan it with two phones while signed out. Check that the RSVP form opens and print a short web address below it for guests who need to type the link.',
      },
    ],
  },
  {
    slug: 'wedding-color-palette',
    title: 'Wedding Color Palette Generator',
    description: 'Pick a wedding color and a mood to create five matching swatches. Share the hex codes with your florist, stationer and wedding party.',
    guide: '/tips/wedding-dress-code-guide-philippines',
    guideLabel: 'Read the wedding attire and dress code guide',
    cta: '/templates',
    ctaLabel: 'Find a matching template',
    related: 'wedding-hashtag-generator',
    faqs: [
      {
        question: 'How many colors should we use on the invitation?',
        answer: 'Start with a light background and dark lettering, then use your main color on a border or the couple’s names. Keep the accent for a small detail such as a ribbon. Check the date and location on a phone as well as a paper proof.',
      },
      {
        question: 'Will a fabric match a hex code exactly?',
        answer: 'Hex codes identify colors on a screen. Ask for a fabric or paper sample and check it at the venue in daylight and evening light. Give guests a range of shades so they can wear something they already own.',
      },
    ],
  },
  {
    slug: 'wedding-timeline-generator',
    title: 'Wedding Timeline Generator',
    description: 'Build a wedding day schedule around your ceremony time. Allow for portraits, travel between venues, dinner and dancing before sharing a draft.',
    guide: '/tips/12-month-wedding-checklist-philippines',
    guideLabel: 'Review your planning checklist',
    cta: '/wedding-website-builder',
    ctaLabel: 'Share your schedule with guests',
    related: 'wedding-countdown',
    faqs: [
      {
        question: 'How does the timeline work backwards from our ceremony?',
        answer: 'The draft starts preparation three hours before the ceremony and invites guests to arrive 30 minutes early. It assumes you get ready at the ceremony venue. Add extra time if your hair and makeup team or driver needs an earlier start.',
      },
      {
        question: 'What should we confirm before sharing the schedule?',
        answer: 'Ask the officiant about ceremony length and the photographer about family portraits. Check the drive at the same time of day, include parking in the travel estimate and confirm the meal and end time with the venue. Share only the guest-facing times on your invitation.',
      },
    ],
  },
] as const;

export type WeddingToolSlug = (typeof WEDDING_TOOLS)[number]['slug'];
