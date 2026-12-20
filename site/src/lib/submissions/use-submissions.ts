// The submissions as Preact state: read once the island mounts, and kept in step with every change, in this page or
// another tab, and with the signed-in profile.
import { useEffect, useState } from 'preact/hooks';
import { getSubmissionsProvider } from './provider.ts';
import type { Submission, SubmissionEvent } from './types.ts';

/** Every submission and event in the store; empty until the island mounts. */
export function useSubmissions(): { submissions: Submission[]; events: SubmissionEvent[] } {
  const [state, setState] = useState<{ submissions: Submission[]; events: SubmissionEvent[] }>({ submissions: [], events: [] });
  useEffect(() => {
    const provider = getSubmissionsProvider();
    const update = () => setState({ submissions: provider.getSnapshot(), events: provider.getEvents() });
    update();
    return provider.subscribe(update);
  }, []);
  return state;
}
