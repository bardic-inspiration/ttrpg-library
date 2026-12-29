// The release bar (docs/site/user-library.md#releases), under the Submissions queue's Approved filter: how many approved
// entries wait, and Start release for an admin. In the local scaffold a release publishes the batch at once and offers
// it as a download laid out as `content/`.
import { downloadFile } from '#site/exporters/io.ts';
import { zip } from '#site/exporters/zip.ts';
import { can } from '#site/lib/auth/permissions.ts';
import type { UserProfile } from '#site/lib/auth/types.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { getSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import { latestRelease, releaseFiles } from '#site/lib/submissions/release-files.ts';
import { releaseBlock, type ReleaseBlock } from '#site/lib/submissions/rules.ts';
import type { Release, Submission } from '#site/lib/submissions/types.ts';
import Button from '../shared/Button.tsx';

const BLOCK_REASONS: Record<ReleaseBlock, string> = {
  guest: 'Admins only',
  forbidden: 'Admins only',
  empty: 'Nothing waiting for a release',
  running: 'A release is still running',
};

export interface ReleaseBarProps {
  user: UserProfile;
  submissions: readonly Submission[];
  releases: readonly Release[];
  /** The local scaffold, where a release publishes at once. */
  local: boolean;
}

export default function ReleaseBar({ user, submissions, releases, local }: ReleaseBarProps) {
  // Read off the stores, so the download outlasts the bar and the page.
  const last = can(user, 'admin') ? latestRelease(submissions, releases) : undefined;
  const waiting = submissions.filter((s) => s.status === 'approved').length;
  const blocked = releaseBlock(user, submissions, releases);
  const start = () =>
    void getSubmissionsProvider()
      .startRelease()
      .then((res) => {
        if (!res.ok) return showToast('That could not be done.');
        showToast(`Released ${res.submissions.length} ${res.submissions.length === 1 ? 'entry' : 'entries'}`);
      });
  const download = () => {
    if (!last) return;
    const data = zip(releaseFiles(last.batch, submissions));
    downloadFile({ name: `release-${last.release.id}.zip`, type: 'application/zip', data: new Blob([data], { type: 'application/zip' }) });
  };
  return (
    <div class="release-bar" role="region" aria-label="Release">
      {waiting === 0 ? (
        <p role="status">Nothing waiting for a release.</p>
      ) : (
        <p>
          {waiting} approved {waiting === 1 ? 'entry waits' : 'entries wait'} for the next release.{' '}
          {local
            ? 'In this preview, starting one marks them published and offers their files to download.'
            : 'Starting one runs the validator and the check for copied text over all of them, then opens a single pull request.'}
        </p>
      )}
      <div class="release-bar__actions">
        {waiting > 0 &&
          (blocked === 'forbidden' || blocked === 'guest' ? (
            <span class="meta">Admins only</span>
          ) : (
            <Button variant="primary" disabled={blocked !== null} title={blocked ? BLOCK_REASONS[blocked] : undefined} onClick={start}>
              Start release
            </Button>
          ))}
        {last && <Button onClick={download}>Download release</Button>}
      </div>
    </div>
  );
}
