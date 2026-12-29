import { Rows } from '@/components/motion';
import { PlatformPage, useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function ShareSettings() {
  const { t, date } = useT();
  const [data, setData] = useState<{ shares: any[]; orgs: { id: number; name: string }[] } | null>(null);
  const [orgId, setOrgId] = useState('');
  const [lang, setLang] = useState('en');
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => { const r = await fetch('/api/share/manage'); if (r.ok) setData(await r.json()); else setMsg('Sign in to manage your links.'); };
  useEffect(() => { load(); }, []);
  const create = async () => {
    const r = await fetch('/api/share/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: orgId || null, lang }) });
    const j = await r.json();
    if (r.ok) { setLink(window.location.origin + j.path); setMsg(''); load(); } else setMsg(j.error);
  };
  const revoke = async (id: string) => { await fetch(`/api/share/manage?id=${id}`, { method: 'DELETE' }); load(); };

  if (!data) return <PlatformPage title={t('Share your verified profile')} back={{ href: '/settings', label: t('Settings') }}><p className="text-sm">{t(msg || 'Loading…')}</p></PlatformPage>;
  return (
    <PlatformPage title={t('Share your verified profile')} back={{ href: '/settings', label: t('Settings') }}>
      <p className="text-sm text-muted-foreground">{t('Anyone with the link sees your name, headline, verifications, experience, education and skills. Never your email. Revoke it any time; links expire after 90 days.')}</p>
      <div className="my-4 flex flex-wrap gap-2">
        <select className="field" aria-label={t('Organization shown on the link')} value={orgId} onChange={(e) => setOrgId(e.target.value)}>
          <option value="">{t('No organization branding')}</option>
          {data.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select className="field" aria-label={t('Language')} value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
        <Button size="sm" onClick={create}>{t('Create link')}</Button>
      </div>
      {link && <p className="text-sm break-all">{t('New link (shown once):')} <a className="underline" href={link}>{link}</a></p>}
      {msg && <p className="text-destructive text-sm">{t(msg)}</p>}
      <Rows className="mt-6 divide-y rounded-md bg-card px-4 text-sm shadow-card empty:hidden">{data.shares.filter((s) => !s.revoked_at).map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 py-3"><span>{t('{language} · opened {n} times · expires {date}', { language: s.lang.toUpperCase(), n: s.views, date: date(s.expires_at) })}</span>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => revoke(s.id)}>{t('Revoke')}</Button></li>
      ))}</Rows>
    </PlatformPage>
  );
}
