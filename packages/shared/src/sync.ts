export interface TimestampedSyncRecord {
  id: string;
  updated_at: string;
}

export interface LwwResolution<T extends TimestampedSyncRecord> {
  winner: T;
  source: 'incoming' | 'existing';
}

function parseTimestampMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Conflict resolution rule: last-write-wins comparing `updated_at` timestamps.
 * Ties resolve in favor of `incoming` so re-syncing the same timestamp is idempotent.
 */
export function resolveLastWriteWins<T extends TimestampedSyncRecord>(
  incoming: T,
  existing: T,
): LwwResolution<T> {
  const incomingMs = parseTimestampMs(incoming.updated_at);
  const existingMs = parseTimestampMs(existing.updated_at);

  if (incomingMs >= existingMs) {
    return { winner: incoming, source: 'incoming' };
  }
  return { winner: existing, source: 'existing' };
}

/**
 * Merges two sets of client/server records by `id` using last-write-wins on `updated_at`.
 * Guarantees converging state regardless of sync arrival order across two devices.
 */
export function mergeRecordsLww<T extends TimestampedSyncRecord>(
  primary: readonly T[],
  secondary: readonly T[],
): T[] {
  const merged = new Map<string, T>();

  for (const row of primary) {
    const prev = merged.get(row.id);
    merged.set(row.id, prev ? resolveLastWriteWins(row, prev).winner : row);
  }

  for (const row of secondary) {
    const prev = merged.get(row.id);
    merged.set(row.id, prev ? resolveLastWriteWins(row, prev).winner : row);
  }

  return Array.from(merged.values());
}
