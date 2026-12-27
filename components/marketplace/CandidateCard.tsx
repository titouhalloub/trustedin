import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';

interface Candidate {
  id: string;
  full_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  trust_score: number;
  reputation_points: number;
}

interface CandidateCardProps {
  candidate: Candidate;
  fit?: number | null;
  semantic?: number | null;
  relevance?: number | null;
  reasons?: string[];
  // Passed only when a role is selected; lets the recruiter label the candidate for that role.
  verdict?: 'fit' | 'no_fit' | null;
  onVerdict?: (v: 'fit' | 'no_fit' | null) => void;
}

export const CandidateCard = ({ candidate, fit, semantic, relevance, reasons, verdict, onVerdict }: CandidateCardProps) => {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <UserAvatar name={candidate.full_name} src={candidate.avatar_url} />
        <CardTitle className="min-w-0 truncate"><Link href={`/${candidate.id}`} className="hover:underline">{candidate.full_name || 'Member'}</Link></CardTitle>
      </CardHeader>
      <CardContent className="flex-grow">
        <p className="text-sm text-muted-foreground line-clamp-3 break-words">
          {candidate.bio || 'No introduction yet.'}
        </p>
        {reasons && reasons.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {reasons.map((r) => <li key={r} className="flex gap-1.5"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />{r.replace(/^1 years/, '1 year')}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          {relevance != null && (
            <Badge className="flex items-center gap-1">Match: {relevance}%</Badge>
          )}
          {fit != null && (
            <Badge className="flex items-center gap-1">Role fit: {fit}</Badge>
          )}
          {semantic != null && (
            <Badge className="flex items-center gap-1">Meaning match: {semantic}%</Badge>
          )}
          <Badge variant="secondary" className="flex items-center gap-1">
            Trust Score {candidate.trust_score}
          </Badge>
          <Badge variant="secondary" className="flex items-center gap-1">
            Reputation {candidate.reputation_points}
          </Badge>
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        {onVerdict && (
          <div className="flex w-full gap-2">
            <Button
              size="sm"
              variant={verdict === 'fit' ? 'default' : 'outline'}
              className="flex-1"
              aria-pressed={verdict === 'fit'}
              onClick={() => onVerdict(verdict === 'fit' ? null : 'fit')}
            >
              <ThumbsUp className="me-1.5 h-4 w-4" /> Good fit
            </Button>
            <Button
              size="sm"
              variant={verdict === 'no_fit' ? 'default' : 'outline'}
              className="flex-1"
              aria-pressed={verdict === 'no_fit'}
              onClick={() => onVerdict(verdict === 'no_fit' ? null : 'no_fit')}
            >
              <ThumbsDown className="me-1.5 h-4 w-4" /> Not a fit
            </Button>
          </div>
        )}
        <Button asChild variant="outline" className="w-full">
          <Link href={`/${candidate.id}`}>View profile</Link>
        </Button>
      </CardFooter>
    </Card>
  );
};
