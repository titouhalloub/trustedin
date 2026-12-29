import { Rows } from '@/components/motion';
import { useState } from 'react';
import Link from 'next/link';
import { UserAvatar } from '@/components/UserAvatar';
import { VerifiedMark } from '@/components/VerifiedMark';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';

interface SuggestedProfile { id: string; full_name: string; username: string; headline?: string | null; trust_score: number; verification_level: string; avatar_url: string | null }

export function ProfileSuggestions({ suggestions = [] }: { suggestions?: SuggestedProfile[] }) {
  const { toast } = useToast();
  const [followed, setFollowed] = useState<string[]>([]);
  if (suggestions.length === 0) return null;

  const follow = async (id: string) => {
    setFollowed((list) => [...list, id]);
    const response = await fetch('/api/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetUserId: id }) }).catch(() => null);
    if (response?.ok) return;
    setFollowed((list) => list.filter((known) => known !== id));
    const answer = await response?.json().catch(() => null);
    toast({ variant: 'destructive', title: 'That did not work', description: answer?.error || answer?.message || 'Please try again.' });
  };

  return (
    <Card>
      <CardHeader className="pb-2 sm:pb-2"><CardTitle>People to follow</CardTitle></CardHeader>
      <CardContent>
        <Rows className="divide-y">
          {suggestions.map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-3 last:pb-0">
              <UserAvatar name={person.full_name} src={person.avatar_url} className="h-9 w-9" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1"><Link href={`/${person.id}`} className="truncate text-sm font-medium hover:underline">{person.full_name || 'Member'}</Link><VerifiedMark level={person.verification_level} className="h-3.5 w-3.5" /></p>
                <p className="truncate text-[13px] text-muted-foreground">{person.headline || `Trust Score ${person.trust_score ?? 0}`}</p>
              </div>
              <Button size="sm" variant="outline" disabled={followed.includes(person.id)} onClick={() => follow(person.id)} aria-label={`Follow ${person.full_name || 'this member'}`}>{followed.includes(person.id) ? 'Following' : 'Follow'}</Button>
            </li>
          ))}
        </Rows>
      </CardContent>
    </Card>
  );
}
