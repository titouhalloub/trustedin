import { useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

type Block = { score: number; max: number; tips: string[]; label?: string };
type Breakdown = { total: number; capped: boolean; blocks: Record<string, Block> };

const LABELS: Record<string, string> = {
  identity: 'Identity',
  open_source: 'Open source',
  network: 'Network',
  completeness: 'Profile completeness',
  outreach: 'Outreach and engagement',
  activity: 'Recent activity',
};

// Explains the Trust Score: points per block and the most valuable next steps.
export function TrustBreakdownCard({ userId, showTips = true }: { userId: string; showTips?: boolean }) {
  const supabase = useSupabaseClient();
  const [data, setData] = useState<Breakdown | null>(null);

  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase
      .from('trust_score_breakdowns')
      .select('total, capped, blocks')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data: row }) => {
        if (!cancelled && row) setData(row as Breakdown);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  if (!data) return null;
  const entries = Object.entries(data.blocks);
  const tips = entries
    .flatMap(([key, b]) => b.tips.map((t) => ({ key, tip: t, gap: b.max - b.score })))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 4);

  return (
    <Card>
      <CardHeader>
        <CardTitle>How your score is built</CardTitle>
        <CardDescription>
          {data.capped
            ? 'Verify your identity to go above Contributor. Until then your score is capped at 399.'
            : `Total ${data.total} out of 1000`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {entries.map(([key, b]) => (
          <div key={key}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{b.label || LABELS[key] || key}</span>
              <span className="text-muted-foreground">{b.score} / {b.max}</span>
            </div>
            <Progress value={(b.score / b.max) * 100} />
          </div>
        ))}
        {showTips && tips.length > 0 && (
          <div className="pt-2">
            <p className="mb-1 text-sm font-medium">Next steps</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {tips.map((t) => (
                <li key={t.key + t.tip}>{t.tip}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
