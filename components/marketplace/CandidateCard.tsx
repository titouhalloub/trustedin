import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import { useVisitorT } from '@/components/platform/visitor';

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

/** The database gives reasons in English, such as "Skills: Go, SQL". The fixed words are translated, the rest is the member's own. */
function reasonText(reason: string, t: (text: string, values?: Record<string, string | number>) => string) {
  const listed = reason.match(/^(Assessed|Skills|Mentions|Keywords|Location): (.*)$/); if (listed) return `${t(listed[1])}: ${listed[2]}`;
  const years = reason.match(/^(\S+) years? \(wanted (.*)\)$/); if (years) return t('Years of experience: {n} (you asked for {range})', { n: years[1], range: `\u2066${years[2]}\u2069` });
  const open = reason.match(/^Open to (.*) work$/); if (open) return t('Open to this kind of work: {kind}', { kind: t(open[1]) });
  const speaks = reason.match(/^Speaks (.*)$/); return speaks ? t('Speaks: {languages}', { languages: speaks[1] }) : t(reason);
}

export const CandidateCard = ({ candidate, fit, semantic, relevance, reasons, verdict, onVerdict }: CandidateCardProps) => {
  const { t } = useVisitorT();
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <UserAvatar name={candidate.full_name} src={candidate.avatar_url} />
        <CardTitle className="min-w-0 truncate"><Link href={`/${candidate.id}`} className="hover:underline">{candidate.full_name || t('Member')}</Link></CardTitle>
      </CardHeader>
      <CardContent className="flex-grow">
        <p className="text-sm text-muted-foreground line-clamp-3 break-words">
          {candidate.bio || t('No introduction yet.')}
        </p>
        {reasons && reasons.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {reasons.map((r) => <li key={r} className="flex gap-1.5"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />{reasonText(r, t)}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          {relevance != null && (
            <Badge className="flex items-center gap-1">{t('Match: {n}%', { n: relevance })}</Badge>
          )}
          {fit != null && (
            <Badge className="flex items-center gap-1">{t('Role fit: {fit}', { fit })}</Badge>
          )}
          {semantic != null && (
            <Badge className="flex items-center gap-1">{t('Meaning match: {n}%', { n: semantic })}</Badge>
          )}
          <Badge variant="secondary" className="flex items-center gap-1">
            {t('Trust Score {n}', { n: candidate.trust_score })}
          </Badge>
          <Badge variant="secondary" className="flex items-center gap-1">
            {t('Reputation {n}', { n: candidate.reputation_points })}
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
              <ThumbsUp className="me-1.5 h-4 w-4" /> {t('Good fit')}
            </Button>
            <Button
              size="sm"
              variant={verdict === 'no_fit' ? 'default' : 'outline'}
              className="flex-1"
              aria-pressed={verdict === 'no_fit'}
              onClick={() => onVerdict(verdict === 'no_fit' ? null : 'no_fit')}
            >
              <ThumbsDown className="me-1.5 h-4 w-4" /> {t('Not a fit')}
            </Button>
          </div>
        )}
        <Button asChild variant="outline" className="w-full">
          <Link href={`/${candidate.id}`}>{t('View profile')}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
};
