import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Search } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { containsAny } from '@/lib/feed';
import { cn, getInitials } from '@/lib/utils';
import { useT } from '@/components/platform/kit';

type Result = { id: string; full_name: string | null; username: string | null; headline: string | null; avatar_url: string | null };

/** Finds members by name. Press "/" anywhere to start typing. */
export function PeopleQuickSearch({ userId, className }: { userId: string; className?: string }) {
  const supabase = useSupabaseClient(); const { t } = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const text = query.trim();

  useEffect(() => {
    setResults(null);
    setFailed(false);
    if (!text) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles').select('id, full_name, username, headline, avatar_url')
        .or(containsAny(['full_name', 'username'], text)).neq('id', userId).limit(8);
      if (stopped) return;
      setFailed(!!error);
      setResults(error ? [] : data);
    }, 250);
    return () => { stopped = true; clearTimeout(timer); };
  }, [text, supabase, userId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (!input.current?.offsetParent) return; // hidden on this screen size
      event.preventDefault();
      input.current.focus();
    };
    const onPointer = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, []);

  const done = () => { setQuery(''); setOpen(false); };

  return (
    <div ref={box} className={cn('relative', className)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <Search aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input ref={input} type="search" value={query} placeholder={t('Find people')} aria-label={t('Find people')} autoComplete="off"
        className="h-8 ps-8" onFocus={() => setOpen(true)} onChange={(e) => { setQuery(e.target.value); setOpen(true); }} />
      {!query && <kbd aria-hidden className="pointer-events-none absolute end-2 top-1/2 hidden h-5 min-w-5 -translate-y-1/2 place-items-center rounded bg-card px-1 font-sans text-xs text-muted-foreground shadow-field md:grid">/</kbd>}
      {open && text && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 max-h-96 min-w-72 overflow-y-auto rounded-xl bg-popover p-2 shadow-menu">
          {results?.map((person) => (
            <Link key={person.id} href={`/${person.id}`} onClick={done} className="flex items-center gap-3 rounded-md p-2 hover:bg-accent focus-visible:bg-accent">
              <Avatar className="h-8 w-8"><AvatarImage src={person.avatar_url ?? undefined} alt="" /><AvatarFallback className="text-xs">{getInitials(person.full_name) || 'U'}</AvatarFallback></Avatar>
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{person.full_name || t('Member')}</span><span className="block truncate text-[13px] text-muted-foreground"><bdi>{person.headline || (person.username ? `@${person.username}` : '')}</bdi></span></span>
            </Link>
          ))}
          <p role="status" className={cn('px-2 py-3 text-sm text-muted-foreground', !!results?.length && 'sr-only')}>
            {!results ? t('Searching…') : failed ? t('The search did not work. Please try again.') : results.length ? t('People: {n}', { n: results.length }) : t('No one found.')}
          </p>
        </div>
      )}
    </div>
  );
}
