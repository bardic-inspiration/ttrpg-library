// The user library as Preact state: the active profile's records, read once the island mounts and kept in step with
// every change, in this page or another tab, and with the signed-in profile.
import { useEffect, useState } from 'preact/hooks';
import { getUserLibraryProvider } from './provider.ts';
import type { UserEntry } from './types.ts';

/** The active profile's records; empty until the island mounts. */
export function useUserLibrary(): UserEntry[] {
  const [records, setRecords] = useState<UserEntry[]>([]);
  useEffect(() => {
    const provider = getUserLibraryProvider();
    setRecords(provider.getSnapshot());
    return provider.subscribe(() => setRecords(provider.getSnapshot()));
  }, []);
  return records;
}
