import { useCallback, useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { rich, useVisitorT } from '@/components/platform/visitor';

interface Row {
  id: string;
  kind: 'endorsement' | 'recommendation';
  skill: string | null;
  body: string | null;
  endorser_id: string;
  endorser: { id: string; full_name: string | null; username: string | null } | null;
}

interface Props {
  profileId: string;
  viewerId?: string | null;
  canEndorse?: boolean;
  name?: string | null;
}

// Endorsements and recommendations from accepted connections. They feed the Trust Score,
// so only connected users can write them (enforced by a database policy).
export function EndorsementsCard({ profileId, viewerId, canEndorse, name }: Props) {
  const { t } = useVisitorT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'endorsement' | 'recommendation'>('endorsement');
  const [skill, setSkill] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from('endorsements')
      .select('id, kind, skill, body, endorser_id, endorser:profiles!endorser_id(id, full_name, username)')
      .eq('endorsee_id', profileId)
      .order('created_at', { ascending: false })
      .limit(30);
    setRows((data as unknown as Row[]) || []);
  }, [supabase, profileId]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    if (!viewerId) return;
    setSaving(true);
    const payload =
      kind === 'endorsement'
        ? { skill: skill.trim(), body: null }
        : { skill: null, body: body.trim() };
    const { error } = await supabase
      .from('endorsements')
      .insert({ endorser_id: viewerId, endorsee_id: profileId, kind, ...payload });
    setSaving(false);
    if (error) {
      toast({
        title: error.code === '23505' ? t('Already done') : t('Could not save'),
        description: error.code === '23505' ? t('You already gave this.') : t(error.message),
        variant: 'destructive',
      });
      return;
    }
    setOpen(false);
    setSkill('');
    setBody('');
    load();
  };

  const remove = async (id: string) => {
    await supabase.from('endorsements').delete().eq('id', id);
    load();
  };

  const skills = rows.filter((r) => r.kind === 'endorsement');
  const recs = rows.filter((r) => r.kind === 'recommendation');
  if (!canEndorse && rows.length === 0) return null;
  const valid = kind === 'endorsement' ? skill.trim().length >= 2 : body.trim().length >= 20;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>{t('Endorsements')}</CardTitle>
        {canEndorse && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            {t('Endorse')}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {skills.length > 0 && (
          <ul className="space-y-1">
            {skills.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span>
                  {rich(t('{skill}, endorsed by {name}'), {
                    skill: <strong>{r.skill}</strong>,
                    name: <Link href={`/${r.endorser?.id}`} className="text-primary hover:underline">{r.endorser?.full_name || r.endorser?.username || t('a connection')}</Link>,
                  })}
                </span>
                {r.endorser_id === viewerId && (
                  <button className="text-xs text-muted-foreground hover:underline" onClick={() => remove(r.id)}>{t('Remove')}</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {recs.map((r) => (
          <blockquote key={r.id} className="border-s-2 ps-3">
            <p dir="auto">{r.body}</p>
            <footer className="mt-1 text-xs text-muted-foreground">
              {r.endorser?.full_name || r.endorser?.username || t('a connection')}
              {r.endorser_id === viewerId && (
                <button className="ms-2 hover:underline" onClick={() => remove(r.id)}>{t('Remove')}</button>
              )}
            </footer>
          </blockquote>
        ))}
        {rows.length === 0 && <p className="text-muted-foreground">{t('No endorsements yet.')}</p>}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Endorse {name}', { name: name || t('this person') })}</DialogTitle>
            <DialogDescription>{t('Only say what you can stand behind. Endorsements are public.')}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button variant={kind === 'endorsement' ? 'default' : 'outline'} size="sm" onClick={() => setKind('endorsement')}>{t('Skill')}</Button>
            <Button variant={kind === 'recommendation' ? 'default' : 'outline'} size="sm" onClick={() => setKind('recommendation')}>{t('Written recommendation')}</Button>
          </div>
          {kind === 'endorsement' ? (
            <Input aria-label={t('Skill')} value={skill} onChange={(e) => setSkill(e.target.value.slice(0, 60))} placeholder={t('Skill, e.g. Negotiation')} />
          ) : (
            <Textarea aria-label={t('Recommendation')} value={body} onChange={(e) => setBody(e.target.value.slice(0, 600))} rows={5} placeholder={t('How have you worked together? (at least 20 characters)')} />
          )}
          <DialogFooter>
            <Button disabled={!valid || saving} onClick={submit}>{t('Publish')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
