// The submissions as Preact state: read once the island mounts, and kept in step with every change, in this page or
// another tab, and with the signed-in profile.
import { useEffect, useState } from 'preact/hooks';
import { getSubmissionsProvider } from './provider.ts';
import type { Release, Submission, SubmissionEvent } from './types.ts';

interface SubmissionsState {
  submissions: Submission[];
  events: SubmissionEvent[];
  releases: Release[];
}

/** Every submission, event, and release in the store; empty until the island mounts. */
export function useSubmissions(): SubmissionsState {
  const [state, setState] = useState<SubmissionsState>({ submissions: [], events: [], releases: [] });
  useEffect(() => {
    const provider = getSubmissionsProvider();
    const update = () => setState({ submissions: provider.getSnapshot(), events: provider.getEvents(), releases: provider.releases() });
    update();
    return provider.subscribe(update);
  }, []);
  return state;
}
