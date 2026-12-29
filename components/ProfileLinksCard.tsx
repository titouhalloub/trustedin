import { useCallback, useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { useVisitorT } from '@/components/platform/visitor';

interface LinkRow {
  id: string;
  kind: 'portfolio' | 'certification' | 'case_study';
  title: string;
  url: string;
  issuer: string | null;
}

const KINDS: Record<LinkRow['kind'], string> = {
  portfolio: 'Portfolio',
  certification: 'Certification',
  case_study: 'Case study',
};

// Portfolio, certification and case-study links. They are self-reported, so they carry a
// small, capped weight in the Trust Score.
export function ProfileLinksCard({ profileId, isOwner }: { profileId: string; isOwner?: boolean }) {
  const { t } = useVisitorT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [rows, setRows] = useState<LinkRow[]>([]);
  const [kind, setKind] = useState<LinkRow['kind']>('portfolio');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [issuer, setIssuer] = useState('');

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from('profile_links')
      .select('id, kind, title, url, issuer')
      .eq('user_id', profileId)
      .order('created_at', { ascending: false });
    setRows((data as LinkRow[]) || []);
  }, [supabase, profileId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const { error } = await supabase
      .from('profile_links')
      .insert({ user_id: profileId, kind, title: title.trim(), url: url.trim(), issuer: issuer.trim() || null });
    if (error) {
      toast({ title: t('Could not add link'), description: t('Use a title and a link starting with https://'), variant: 'destructive' });
      return;
    }
    setTitle('');
    setUrl('');
    setIssuer('');
    load();
  };

  const remove = async (id: string) => {
    await supabase.from('profile_links').delete().eq('id', id);
    load();
  };

  if (!isOwner && rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Portfolio and certifications')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {rows.map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="break-words font-medium text-primary hover:underline">
                {r.title}
              </a>
              <p className="text-xs text-muted-foreground">
                {t(KINDS[r.kind])}
                {r.issuer ? ` · ${r.issuer}` : ''}
              </p>
            </div>
            {isOwner && (
              <button className="text-xs text-muted-foreground hover:underline" onClick={() => remove(r.id)}>{t('Remove')}</button>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="text-muted-foreground">{t('Add links that prove your work.')}</p>}
        {isOwner && (
          <div className="space-y-2 border-t pt-3">
            <select
              aria-label={t('Kind of link')}
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={kind}
              onChange={(e) => setKind(e.target.value as LinkRow['kind'])}
            >
              {Object.entries(KINDS).map(([k, l]) => (
                <option key={k} value={k}>{t(l)}</option>
              ))}
            </select>
            <Input aria-label={t('Title')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Title')} />
            <Input aria-label={t('Link address')} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
            {kind === 'certification' && (
              <Input aria-label={t('Issuer')} value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder={t('Issuer, e.g. AWS')} />
            )}
            <Button size="sm" disabled={title.trim().length < 2 || !/^https:\/\//i.test(url.trim())} onClick={add}>
              {t('Add link')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
