type WithId = { id: string | number; created_at: string };

/** Adds new rows and refreshes known ones by id, oldest first. Never duplicates a message. */
export function mergeMessages<T extends WithId>(current: T[], incoming: T[]): T[] {
  const byId = new Map<string | number, T>();
  for (const m of current) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, { ...byId.get(m.id), ...m });
  return [...byId.values()].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export const MESSAGE_POLL_MS = 5000;
