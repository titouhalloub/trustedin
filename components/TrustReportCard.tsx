import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatDistanceToNow } from 'date-fns';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Count } from '@/components/motion';
import { Skeleton } from '@/components/ui/skeleton';

interface ScoreData {
  score: number;
  badge: string;
  history: {
    delta: number;
    reason: string;
    created_at: string;
    new_score: number;
  }[];
}

interface TrustReportCardProps {
  userId: string;
  /** The viewer looks at their own score. The full report is only for its owner. */
  own?: boolean;
}

const reasonText: { [key:string]: string } = {
    'identity_verification': 'Identity confirmed',
    'endorsement_received': 'New endorsement',
    'endorsement_given': 'Endorsement given',
    'post_engagement': 'Activity on posts',
    'engagement_quality': 'Activity in messages',
    'inactivity_decay': 'No activity',
    'manual_adjustment': 'Changed by the team',
    'initial_calculation': 'First score'
}

export function TrustReportCard({ userId, own = false }: TrustReportCardProps) {
  const [scoreData, setScoreData] = useState<ScoreData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    const fetchScore = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/score/${userId}`);
        if (!response.ok) throw new Error('Failed to fetch trust score.');
        const data: ScoreData = await response.json();
        setScoreData(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchScore();
  }, [userId]);

  if (isLoading) {
    return <Card><CardContent className="p-4"><Skeleton className="h-64 w-full" /></CardContent></Card>;
  }

  if (error || !scoreData) {
    return <Card><CardContent className="p-4 text-destructive">{error || 'Could not load score report.'}</CardContent></Card>;
  }

  const { score, badge, history } = scoreData;
  const chartData = history.map(h => ({ name: new Date(h.created_at).toLocaleDateString(), score: h.new_score })).reverse();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">Trust Score</CardTitle>
        <p className="flex items-baseline gap-1.5"><span className="text-4xl font-semibold tabular-nums tracking-[-0.03em]"><Count value={score} /></span><span className="text-sm text-muted-foreground">of 1,000 · {badge}</span></p>
        <Progress value={score / 10} aria-label="Trust Score" />
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <h3 className="text-[13px] font-medium">Trend</h3>
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }} />
                <Area type="monotone" dataKey="score" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorScore)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-xs text-muted-foreground">Not enough data for a trend chart.</p>
          )}
        </div>

        <div className="mt-4 pt-4 border-t space-y-2">
          <h3 className="text-[13px] font-medium">Recent changes</h3>
          {history.length > 0 ? (
            history.slice(0, 3).map((item, index) => (
              <div key={index} className="flex justify-between items-center text-xs">
                <div>
                  <p className="font-medium text-foreground">{reasonText[item.reason] || 'Update'}</p>
                  <p className="text-muted-foreground">{formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}</p>
                </div>
                <span className={`font-semibold text-sm ${item.delta >= 0 ? 'text-success' : 'text-destructive'}`}>{item.delta > 0 ? `+${item.delta}` : item.delta}</span>
              </div>
            ))
          ) : (
            <p className="text-xs text-muted-foreground">No recent score changes.</p>
          )}
        </div>
      </CardContent>
      {own && <div className="border-t px-4 py-3 sm:px-5"><Link href="/trust-report" className="text-sm text-link hover:underline">Open the full trust report</Link></div>}
    </Card>
  );
}