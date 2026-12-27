import { useEffect, useState } from 'react';

/** True from 1024px up, null until known. Lets a card be mounted in one column only, so it loads its data once. */
export function useIsWide(): boolean | null {
  const [isWide, setIsWide] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isWide;
}
