import type { AppReview } from '@/types/review';

// Historical setup SQL inserted these examples with random IDs and approval
// flags. Match both fields so real reviews by couples with the same names stay.
const samples = new Map([
  ['Mia & Carlo', 'QuickWeds made our RSVPs feel effortless. We finally had one place for guest answers, questions, budget notes, and the planning checklist.'],
  ['Sofia & Daniel', 'The dashboard helped us stop jumping between chats and spreadsheets. Our guests had the website, and we had the calm planning view.'],
  ['Ari & James', 'We wanted something elegant without hiring a designer. QuickWeds gave us a beautiful site and the tools to manage everything behind it.'],
]);

export const SAMPLE_REVIEW_COUNT = samples.size;

export function publicReviews(reviews: AppReview[]) {
  return reviews.filter(review => review.status === 'approved' && samples.get(review.couple_names) !== review.quote);
}
