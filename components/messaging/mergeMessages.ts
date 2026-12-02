type WithId = { id: string | number; created_at?: string };

/** Adds new rows and refreshes known ones by id, oldest first. Never duplicates a message. */
export function mergeMessages<T extends WithId>(current: T[], incoming: T[]): T[] {
  const byId = new Map<string | number, T>();
  for (const m of current) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, { ...byId.get(m.id), ...m });
  return [...byId.values()].sort(
    (a, b) => (a.created_at ? new Date(a.created_at).getTime() : 0) - (b.created_at ? new Date(b.created_at).getTime() : 0),
  );
}

export const MESSAGE_POLL_MS = 5000;
