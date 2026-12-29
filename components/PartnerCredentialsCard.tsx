import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useVisitorT } from '@/components/platform/visitor';

type Cred = { kind: string; title: string; level: string | null; org: string };

/** Credentials an approved partner organization issued to this profile. Renders nothing when there are none. */
export default function PartnerCredentialsCard({ profileId }: { profileId: string }) {
  const { t } = useVisitorT();
  const [items, setItems] = useState<Cred[]>([]);
  useEffect(() => {
    let live = true;
    fetch(`/api/profile/credentials?id=${profileId}`).then((r) => (r.ok ? r.json() : [])).then((j) => { if (live && Array.isArray(j)) setItems(j); }).catch(() => {});
    return () => { live = false; };
  }, [profileId]);
  if (items.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{t('Partner credentials')}</CardTitle></CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {items.map((c, i) => (
            <li key={i}>
              <span className="font-medium">✓ {c.title}{c.level ? ` (${c.level})` : ''}</span>
              <span className="block text-muted-foreground">{c.kind === 'placement' ? t('Placement confirmed by') : t('Assessed by')} {c.org}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
