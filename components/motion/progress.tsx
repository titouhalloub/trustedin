import { useEffect, useSyncExternalStore } from 'react';
import { useRouter } from 'next/router';

/*
 * Answers every click at once: a thin bar at the top runs while a page opens or a change is saved,
 * and the link or button that was pressed stays dimmed until then.
 */
let state: { work: number; path: string | null } = { work: 0, path: null };
let pressed: Element | null = null;
const watching = new Set<() => void>();
const set = (next: Partial<typeof state>) => {
  state = { ...state, ...next };
  const busy = state.work > 0 || state.path !== null;
  document.documentElement.toggleAttribute('data-busy', busy);
  if (busy) pressed?.setAttribute('data-pending', '');
  else document.querySelectorAll('[data-pending]').forEach((node) => node.removeAttribute('data-pending'));
  watching.forEach((tell) => tell());
};
const subscribe = (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell); }; };

/** Shows the bar until the promise is settled. */
export async function showWork<R>(work: Promise<R>): Promise<R> {
  set({ work: state.work + 1 });
  try { return await work; } finally { set({ work: state.work - 1 }); }
}

/** The page that is being opened, so a menu can highlight it before it is there. */
export const usePendingPath = () => useSyncExternalStore(subscribe, () => state.path, () => null);

export function ProgressBar() {
  const { events } = useRouter();
  const busy = useSyncExternalStore(subscribe, () => state.work > 0 || state.path !== null, () => false);

  useEffect(() => {
    const start = (url: string, { shallow }: { shallow: boolean }) => { if (!shallow) set({ path: new URL(url, window.location.origin).pathname }); };
    // A second click cancels the first one, whose end must not hide the bar of the second.
    const stop = (url: string) => { if (state.path === new URL(url, window.location.origin).pathname) set({ path: null }); };
    const failed = (_error: unknown, url: string) => stop(url);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (event: MouseEvent) => {
      pressed = (event.target as Element | null)?.closest?.('a, button') ?? null;
      clearTimeout(timer);
      timer = setTimeout(() => { pressed = null; }, 1000);
    };
    events.on('routeChangeStart', start);
    events.on('routeChangeComplete', stop);
    events.on('routeChangeError', failed);
    document.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(timer);
      events.off('routeChangeStart', start);
      events.off('routeChangeComplete', stop);
      events.off('routeChangeError', failed);
      document.removeEventListener('click', onClick, true);
    };
  }, [events]);

  return <div aria-hidden className="progress-bar" data-on={busy ? '' : undefined} />;
}
