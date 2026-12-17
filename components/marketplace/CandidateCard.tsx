import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';

interface Candidate {
  id: string;
  full_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  trust_score: number;
  reputation_points: number;
}

// Safely get initials, even if name is null, undefined, or empty
const getInitials = (name?: string | null) => {
  if (!name) return '??'; // fallback placeholder if no name
  return name
    .split(' ')
    .filter(Boolean) // remove empty parts
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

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
      <CardHeader className="flex-row items-center gap-4">
        <Avatar className="h-12 w-12">
          {candidate.avatar_url ? (
            <AvatarImage src={candidate.avatar_url} alt={candidate.full_name || 'Candidate'} />
          ) : (
            <AvatarFallback>{getInitials(candidate.full_name)}</AvatarFallback>
          )}
        </Avatar>
        <div>
          <CardTitle className="text-lg">{candidate.full_name || 'Unknown Candidate'}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex-grow">
        <p className="text-sm text-muted-foreground line-clamp-3">
          {candidate.bio || 'No bio available.'}
        </p>
        {reasons && reasons.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {reasons.map((r) => <li key={r} className="text-foreground">✓ {r.replace(/^1 years/, '1 year')}</li>)}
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
            <ShieldCheck className="h-4 w-4 text-green-500" /> Trust Score: {candidate.trust_score}
          </Badge>
          <Badge variant="secondary" className="flex items-center gap-1">
            <Star className="h-4 w-4 text-yellow-500" /> Reputation: {candidate.reputation_points}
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
              <ThumbsUp className="mr-1 h-4 w-4" /> Good fit
            </Button>
            <Button
              size="sm"
              variant={verdict === 'no_fit' ? 'destructive' : 'outline'}
              className="flex-1"
              aria-pressed={verdict === 'no_fit'}
              onClick={() => onVerdict(verdict === 'no_fit' ? null : 'no_fit')}
            >
              <ThumbsDown className="mr-1 h-4 w-4" /> Not a fit
            </Button>
          </div>
        )}
        <Button asChild className="w-full">
          <Link href={`/${candidate.id}`}>View Profile</Link>
        </Button>
      </CardFooter>
    </Card>
  );
};
