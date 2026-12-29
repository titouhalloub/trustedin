import { Enter } from '@/components/motion';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Search } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { CandidateCard } from '@/components/marketplace/CandidateCard';
import { EmptyState, PageHeader } from '@/components/PageHeader';
import { Pager } from '@/components/Pager';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

const PER_PAGE = 9;

interface Candidate {
  id: string; full_name: string; username: string; avatar_url: string | null; bio: string | null;
  trust_score: number; reputation_points: number; verification_level: string;
}

export default function MarketplacePage() {
  const supabase = useSupabaseClient();
  const { isActive: allowed, loading: checking } = useSubscriptionStatus();
  const [query, setQuery] = useState('');
  const [text] = useDebounce(query.trim(), 400);
  const [page, setPage] = useState(1);
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { setPage(1); }, [text]);

  useEffect(() => {
    if (!allowed) return;
    let stopped = false;
    setPeople(null);
    // One more than a page, to know whether there is a next one.
    supabase.rpc('search_candidates', { search_query: text, page_limit: PER_PAGE + 1, page_offset: (page - 1) * PER_PAGE }).then(({ data, error }) => {
      if (stopped) return;
      if (error) console.error('Error searching candidates:', error.message);
      setFailed(!!error);
      setPeople(data || []);
    });
    return () => { stopped = true; };
  }, [text, page, allowed, supabase]);

  const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';
  return (
    <main className="page">
      <PageHeader title="Talent market" description="Members who can be found by recruiters, with their Trust Score." />
      {checking ? <div className={grid}>{[1, 2, 3].map((n) => <Skeleton key={n} className="h-56" />)}</div>
        : !allowed ? <EmptyState title="This page is part of the recruiter plan" action={<Button asChild><Link href="/subscriptions">See plans</Link></Button>}>With an active plan you can search members by name, skill or introduction.</EmptyState>
        : (
          <>
            <div className="relative mb-6 max-w-md"><Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Search members" placeholder="Name, skill or introduction" className="ps-9" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
            {!people ? <div role="status" aria-label="Searching" className={grid}>{[1, 2, 3].map((n) => <Skeleton key={n} className="h-56" />)}</div>
              : people.length === 0 ? <EmptyState title={failed ? 'The search did not work' : 'No one found'}>{failed ? 'Please try again.' : text ? 'Try fewer or other words.' : undefined}</EmptyState>
              : <div className={grid}>{people.slice(0, PER_PAGE).map((person, index) => <Enter key={person.id} index={index} className="grid"><CandidateCard candidate={person} /></Enter>)}</div>}
            {people && <Pager page={page} hasNext={people.length > PER_PAGE} onPage={setPage} />}
          </>
        )}
    </main>
  );
}
