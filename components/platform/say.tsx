import { useVisitorT } from '@/components/platform/visitor';

/** One translated text, for shared controls that do not need the rest of useT. */
export function Say({ children }: { children: string }) { const { t } = useVisitorT(); return <>{t(children)}</>; }
