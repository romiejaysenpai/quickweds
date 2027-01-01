import type { AppReview } from '@/types/review';

export function calculateReviewStats(reviews: AppReview[]) {
  if (!reviews || reviews.length === 0) {
    return {
      averageRating: 0,
      totalCount: 0,
      fiveStarPercentage: 0,
      verifiedCount: 0,
      ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    };
  }

  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let totalRating = 0;
  let verified = 0;

  for (const review of reviews) {
    const r = Math.min(5, Math.max(1, review.rating || 5));
    distribution[r] = (distribution[r] || 0) + 1;
    totalRating += r;
    if (review.verified_couple) {
      verified += 1;
    }
  }

  const average = totalRating / reviews.length;
  const fiveStars = distribution[5] || 0;

  return {
    averageRating: Math.round(average * 10) / 10,
    totalCount: reviews.length,
    fiveStarPercentage: Math.round((fiveStars / reviews.length) * 100),
    verifiedCount: verified,
    ratingDistribution: distribution,
  };
}
