import { FREE_PLAN_LIMITS } from '@/lib/planner-limits';

export type FeatureKey = 'budget' | 'checklist' | 'rsvp' | 'seating' | 'website';

export type FeatureContent = {
  key: FeatureKey;
  path: string;
  shortName: string;
  title: string;
  description: string;
  keyword: string;
  keywords: string[];
  eyebrow: string;
  headline: string;
  highlight: string;
  subheadline: string;
  demoLabel: string;
  demoTitle: string;
  demoDescription: string;
  features: Array<{ title: string; body: string; icon: string }>;
  benefits: string[];
  steps: Array<{ title: string; body: string }>;
  preparation?: {
    title: string;
    description: string;
    items: Array<{ title: string; body: string; href: string; linkLabel: string }>;
  };
  faq: Array<{ question: string; answer: string }>;
};

export const featureContent: Record<FeatureKey, FeatureContent> = {
  budget: {
    key: 'budget',
    path: '/wedding-budget-planner',
    shortName: 'Budget Planner',
    title: 'Free Wedding Budget Planner & Calculator | QuickWeds',
    description: 'Plan wedding expenses with a free wedding budget planner and calculator. Track payments, remaining costs, and every category with QuickWeds.',
    keyword: 'wedding budget planner',
    keywords: ['wedding budget planner', 'wedding budget calculator', 'wedding budget template', 'wedding expenses', 'wedding cost calculator'],
    eyebrow: 'Free wedding budget planner',
    headline: 'Plan your dream wedding',
    highlight: 'without overspending.',
    subheadline: 'Track every wedding expense, calculate your total budget, collaborate with your partner, and stay organized from engagement to wedding day.',
    demoLabel: 'Try the calculator',
    demoTitle: 'A budget that stays in view.',
    demoDescription: 'Adjust the budget and see how every category affects the celebration you are planning.',
    features: [
      { title: 'One clear total', body: 'See paid, due, and remaining costs without bouncing between spreadsheets.', icon: 'WalletCards' },
      { title: 'Category clarity', body: 'Group expenses by venue, food, attire, photography, and the details that matter.', icon: 'PieChart' },
      { title: 'Shared decisions', body: 'Keep your partner or planner aligned around the same source of truth.', icon: 'HeartHandshake' },
    ],
    benefits: ['Feel confident before you book', 'Spot overspending before it becomes stressful', 'Keep deposits, due dates, and notes together'],
    steps: [
      { title: 'Set your total', body: 'Start with the number that feels right for your wedding.' },
      { title: 'Add real costs', body: 'Log estimates, deposits, and final payments as you plan.' },
      { title: 'Plan with calm', body: 'Use the remaining balance to guide every next decision.' },
    ],
    faq: [
      { question: 'Is the QuickWeds wedding budget planner free?', answer: 'Yes. You can start planning your wedding budget in QuickWeds for free and keep your essential expenses organized in one place.' },
      { question: 'Can I use this as a wedding budget calculator?', answer: 'Yes. Add your target budget and category expenses to see the amount remaining and how your spending is distributed.' },
      { question: 'Can my partner help manage the wedding budget?', answer: 'Yes. QuickWeds supports collaboration so the people planning with you can stay on the same page.' },
    ],
  },
  checklist: {
    key: 'checklist',
    path: '/wedding-checklist',
    shortName: 'Wedding Checklist',
    title: 'Free Wedding Checklist & Timeline | QuickWeds',
    description: 'Stay organized with a free wedding checklist and timeline. Track due dates, planning progress, and shared tasks with QuickWeds.',
    keyword: 'wedding checklist',
    keywords: ['wedding checklist', 'wedding planning checklist', 'printable wedding checklist', 'wedding timeline'],
    eyebrow: 'Free wedding checklist',
    headline: 'Never forget another',
    highlight: 'wedding task again.',
    subheadline: 'A flexible wedding planning checklist with due dates, milestones, and a shared view for every person helping bring your day together.',
    demoLabel: 'Try the checklist',
    demoTitle: 'Your next right step, right on time.',
    demoDescription: 'Check off a few tasks to see how a living wedding timeline keeps your plans moving.',
    features: [
      { title: 'Smart checklist', body: 'Start with proven tasks, then make the list completely your own.', icon: 'ListTodo' },
      { title: 'Built-in timeline', body: 'See what needs attention now, next month, and before the big day.', icon: 'CalendarClock' },
      { title: 'Shared progress', body: 'Assign and complete tasks together without reminder overload.', icon: 'UsersRound' },
    ],
    benefits: ['Replace planning panic with a clear path', 'Give every helper a useful next step', 'Keep important deadlines from slipping through'],
    steps: [
      { title: 'Choose your date', body: 'Let your wedding date anchor every milestone.' },
      { title: 'Make it yours', body: 'Add custom tasks for your traditions, priorities, and vendors.' },
      { title: 'Celebrate progress', body: 'Check things off and always know what matters next.' },
    ],
    faq: [
      { question: 'Is this wedding checklist free?', answer: 'Yes. QuickWeds gives couples a free way to start organizing essential wedding tasks and planning milestones.' },
      { question: 'Can I create a personalized wedding planning checklist?', answer: 'Yes. You can add custom tasks and shape the plan around your date, wedding style, and priorities.' },
      { question: 'Can I share my checklist with my partner?', answer: 'Yes. Collaboration keeps both of you aware of progress, upcoming dates, and what needs a decision.' },
    ],
  },
  rsvp: {
    key: 'rsvp',
    path: '/wedding-rsvp',
    shortName: 'Wedding RSVP',
    title: 'Free Wedding RSVP Website & Guest Manager | QuickWeds',
    description: 'Collect wedding RSVPs online with a shareable link or QR code. Guests can reply from their phones, and you can see who has responded in QuickWeds.',
    keyword: 'wedding RSVP',
    keywords: ['wedding RSVP', 'online RSVP', 'wedding RSVP website', 'RSVP tracker', 'guest management'],
    eyebrow: 'Free online wedding RSVP',
    headline: 'Collect online wedding RSVPs',
    highlight: 'in one place.',
    subheadline: 'Share your RSVP link or QR code. Guests can accept or decline in their browser, and you can track replies and see who still needs a reminder.',
    demoLabel: 'Try the RSVP dashboard',
    demoTitle: 'Every response, beautifully organized.',
    demoDescription: 'Switch a guest status to see how quickly a scattered RSVP list becomes a clear plan.',
    features: [
      { title: 'Guest-friendly RSVP', body: 'A polished mobile experience makes it easy for guests to say yes.', icon: 'MailCheck' },
      { title: 'QR-ready sharing', body: 'Share a link or QR code from invitations, messages, and your wedding website.', icon: 'QrCode' },
      { title: 'Helpful details', body: 'Capture meal choices, plus-ones, and the notes you need before the day.', icon: 'UtensilsCrossed' },
    ],
    benefits: ['Know your numbers before your final vendor count', 'Follow up with pending guests thoughtfully', 'Keep guest answers alongside the rest of your plan'],
    steps: [
      { title: 'Create your RSVP page', body: 'Add the details guests need and match it to your wedding site.' },
      { title: 'Share your link', body: 'Send a beautiful, mobile-ready RSVP experience anywhere your guests are.' },
      { title: 'Watch responses arrive', body: 'Use your live dashboard to plan meals, seating, and reminders.' },
    ],
    preparation: {
      title: 'Prepare your wedding RSVP before sending invitations',
      description: 'Decide what each invitation includes so guest replies give you a useful headcount.',
      items: [
        { title: 'Set a reply deadline', body: 'Check when your caterer needs final numbers, then leave time to contact guests who have not replied.', href: '/tips/wedding-rsvp-wording', linkLabel: 'Copy English and Tagalog RSVP wording' },
        { title: 'Confirm each invitation’s seats', body: 'Decide who is invited, whether children are included, and whether a plus-one is allowed before sharing the link.', href: '/user-guide/rsvp-guest-list', linkLabel: 'Read the RSVP and guest-list guide' },
        { title: 'Check the guest experience', body: 'Preview your invitation on a phone and check that the date, venue, deadline, and meal information are clear.', href: '/demo', linkLabel: 'Explore the QuickWeds product demo' },
      ],
    },
    faq: [
      { question: 'Can I create a free wedding RSVP website?', answer: 'Yes. Choose a free-to-publish wedding website template and collect RSVPs online. Guests reply in their browser without downloading an app or creating a QuickWeds account.' },
      { question: 'Can guests select meals and add a plus-one?', answer: 'Guests can share meal preferences and dietary notes. Plus-one and household responses depend on your RSVP settings and the seats reserved for their invitation.' },
      { question: 'Can I send RSVP reminders?', answer: `Yes. Review pending guests and follow up personally, or send a reminder email from QuickWeds. Free weddings include ${FREE_PLAN_LIMITS.userTriggeredEmails} user-triggered guest emails shared across reminders, seat emails, and thank-you emails. Planner Pro removes that allowance limit. Automatic RSVP confirmations and host notifications do not use this allowance.` },
    ],
  },
  seating: {
    key: 'seating',
    path: '/wedding-seating-chart',
    shortName: 'Seating Chart',
    title: 'Wedding Seating Chart Maker | QuickWeds',
    description: 'Design a beautiful wedding seating chart with QuickWeds. Assign guests to tables, plan seats, and share a QR seat search for your celebration.',
    keyword: 'wedding seating chart',
    keywords: ['wedding seating chart', 'seating planner', 'seating chart maker', 'table planner'],
    eyebrow: 'Wedding seating chart maker',
    headline: 'Design your perfect',
    highlight: 'seating plan.',
    subheadline: 'Move from guest list to table plan with a visual wedding seating chart that makes every assignment feel clear and considered.',
    demoLabel: 'Try the seating planner',
    demoTitle: 'A place for every guest.',
    demoDescription: 'Drag a guest between tables in this live preview, then see how the room starts to take shape.',
    features: [
      { title: 'Visual table planner', body: 'Arrange tables the way your reception room will actually feel.', icon: 'Armchair' },
      { title: 'Guest assignments', body: 'Move guests from your list to a seat without losing the bigger picture.', icon: 'UsersRound' },
      { title: 'QR seat search', body: 'Help guests find their table quickly with a simple arrival experience.', icon: 'QrCode' },
    ],
    benefits: ['Make table decisions with everyone visible', 'Avoid duplicate assignments and seat-search chaos', 'Carry your seating plan through to the wedding day'],
    steps: [
      { title: 'Bring in your guests', body: 'Start with your RSVP list and confirmed guests.' },
      { title: 'Place your tables', body: 'Set up the layout that works for your venue and guest count.' },
      { title: 'Assign with confidence', body: 'Move guests, review balance, and share the final plan.' },
    ],
    faq: [
      { question: 'Is QuickWeds a wedding seating chart maker?', answer: 'Yes. QuickWeds helps couples organize guests and create a visual seating plan for their wedding reception.' },
      { question: 'Can I move guests between tables?', answer: 'Yes. The seating planner is designed for flexible assignments as RSVPs and table ideas change.' },
      { question: 'Can guests find their seat using a QR code?', answer: 'QuickWeds includes QR-friendly seat-finder tools to make arrival smoother for guests and hosts.' },
    ],
  },
  website: {
    key: 'website',
    path: '/wedding-website-builder',
    shortName: 'Website Builder',
    title: 'Free Wedding Website Builder | QuickWeds',
    description: 'Create a free wedding website with built-in RSVP. Pick a template, add your venue, photos, and schedule, then share one link with your guests.',
    keyword: 'wedding website builder',
    keywords: ['wedding website builder', 'free wedding website', 'wedding website', 'create wedding website'],
    eyebrow: 'Free wedding website builder',
    headline: 'Create a free wedding website',
    highlight: 'with online RSVP.',
    subheadline: 'Choose a free-to-publish template, add your venue and schedule, then share your wedding website with built-in RSVP. Cinematic and Canva-style designs are free to build and preview; publishing them requires Pro.',
    demoLabel: 'Try the live preview',
    demoTitle: 'Your celebration, in one beautiful link.',
    demoDescription: 'Choose a style and watch a responsive wedding website preview update instantly.',
    features: [
      { title: 'Made-for-you pages', body: 'Share your story, schedule, venue, registry, gallery, and FAQs in one calm home.', icon: 'PanelsTopLeft' },
      { title: 'Built-in RSVP', body: 'Make it easy for guests to respond without juggling separate tools.', icon: 'Send' },
      { title: 'Looks great everywhere', body: 'A polished design for phones, tablets, and the people you love most.', icon: 'Smartphone' },
    ],
    benefits: ['Give guests one trustworthy source for every detail', 'Launch without needing design or coding skills', 'Connect your website directly to your RSVP and planning tools'],
    steps: [
      { title: 'Choose a look', body: 'Start with a wedding template that feels like you.' },
      { title: 'Add your details', body: 'Fill in your story, event information, photos, and guest essentials.' },
      { title: 'Share with joy', body: 'Send your personal link and let QuickWeds keep the details organized.' },
    ],
    preparation: {
      title: 'What to include on your wedding website',
      description: 'Gather these details before sharing your invitation so guests can plan their visit and reply confidently.',
      items: [
        { title: 'Ceremony and reception details', body: 'List each venue, its address, and arrival time. Explain any travel between the ceremony and reception.', href: '/user-guide/wedding-website-builder', linkLabel: 'Follow the wedding website setup guide' },
        { title: 'Guest questions and RSVP deadline', body: 'Include the dress code, a contact person, and a clear reply deadline. State who each invitation covers.', href: '/tips/wedding-rsvp-wording', linkLabel: 'Find wedding RSVP wording examples' },
        { title: 'A design that fits your celebration', body: 'Preview the layout on a phone, check your photos and names, and review the template’s publishing requirements.', href: '/templates', linkLabel: 'Browse wedding website templates' },
      ],
    },
    faq: [
      { question: 'Is the QuickWeds wedding website builder free?', answer: 'Yes. Choose a free-to-publish template to create and share your wedding website with online RSVP. Cinematic and Canva-style designs are free to build and preview; publishing them requires Pro.' },
      { question: 'What can I include on my wedding website?', answer: 'QuickWeds gives you room for your story, event details, venue, schedule, gallery, RSVP, registry, and frequently asked questions.' },
      { question: 'Can I use my wedding website on mobile?', answer: 'Yes. QuickWeds wedding websites are designed to be easy to view and use from phones, tablets, and desktop browsers.' },
    ],
  },
};

export const featureKeys = Object.keys(featureContent) as FeatureKey[];
