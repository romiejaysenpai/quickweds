import { getCachedServerValue } from '@/lib/server-cache';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { publicReviews, SAMPLE_REVIEW_COUNT } from '@/lib/public-reviews';
import type { AppReview } from '@/types/review';

const REVIEWS_CACHE_TTL_MS = 5 * 60 * 1000;

export async function getServerApprovedReviews(limit = 50): Promise<{
  reviews: AppReview[];
  hasDatabaseReviews: boolean;
}> {
  const { value } = await getCachedServerValue<{
    reviews: AppReview[];
    hasDatabaseReviews: boolean;
  }>(
    `app_reviews:approved:public:v2:${limit}`,
    REVIEWS_CACHE_TTL_MS,
    async () => {
      try {
        const db = getSupabaseAdminClient() as any;
        const { data, error } = await db
          .from('app_reviews')
          .select('id,couple_names,wedding_role,detail,rating,quote,story,verified_couple,status,is_featured,created_at')
          .eq('status', 'approved')
          .order('is_featured', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(limit + SAMPLE_REVIEW_COUNT);

        if (error) throw error;
        const reviews = publicReviews(data ?? []).slice(0, limit);
        return { reviews, hasDatabaseReviews: reviews.length > 0 };
      } catch {
        console.warn('Unable to load approved public reviews.');
        return {
          reviews: [],
          hasDatabaseReviews: false,
        };
      }
    },
  );

  return value;
}
