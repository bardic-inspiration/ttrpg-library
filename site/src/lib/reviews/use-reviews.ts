// The reviews as Preact state: read once the island mounts, and kept in step with every change,
// in this page or another tab, and with the signed-in profile.
import { useEffect, useState } from 'preact/hooks';
import { getReviewsProvider } from './provider.ts';
import type { Review } from './types.ts';

/** Every review in the store; empty until the island mounts. */
export function useReviews(): Review[] {
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    const provider = getReviewsProvider();
    setReviews(provider.getSnapshot());
    return provider.subscribe(() => setReviews(provider.getSnapshot()));
  }, []);
  return reviews;
}
