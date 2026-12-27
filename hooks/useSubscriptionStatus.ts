import { useEffect, useState } from 'react';
import { useSessionContext } from '@supabase/auth-helpers-react';

// One answer per member, shared by every component on the page and kept for a minute.
let cached: { userId: string; at: number; answer: Promise<boolean> } | null = null;

function loadAccess(userId: string): Promise<boolean> {
  if (cached && cached.userId === userId && Date.now() - cached.at < 60_000) return cached.answer;
  const answer = fetch('/api/me/access').then(async (response) => {
    if (!response.ok) throw new Error(`Access check failed: ${response.status}`);
    return !!(await response.json()).recruiter;
  });
  cached = { userId, at: Date.now(), answer };
  answer.catch(() => { cached = null; });
  return answer;
}

export const clearAccessCache = () => { cached = null; };

/** Whether the signed-in member may use the recruiter tools. The server applies the same rule to each request. */
export function useSubscriptionStatus(_userId?: string) {
  const { isLoading, session } = useSessionContext();
  const userId = session?.user?.id;
  const [state, setState] = useState<{ userId?: string; isActive: boolean }>({ isActive: false });

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadAccess(userId)
      .catch((error) => { console.error(error); return false; })
      .then((isActive) => { if (!cancelled) setState({ userId, isActive }); });
    return () => { cancelled = true; };
  }, [userId]);

  const known = !!userId && state.userId === userId;
  return { isActive: known && state.isActive, loading: isLoading || (!!userId && !known) };
}
