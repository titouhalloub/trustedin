import { useEffect, type ReactNode } from 'react';
import { DirectionProvider } from '@radix-ui/react-direction';
import { useVisitorT } from '@/components/platform/visitor';

/** Gives the whole document the chosen language and direction. Dialogs, menus and lists open outside the page, so they need it too. */
export function Direction({ children }: { children: ReactNode }) {
  const { lang, dir } = useVisitorT();
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = dir; }, [lang, dir]);
  return <DirectionProvider dir={dir}>{children}</DirectionProvider>;
}
