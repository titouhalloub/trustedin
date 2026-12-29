import { Rows } from '@/components/motion';
import Link from 'next/link';
import { useState } from 'react';
import { Check, Field, LevelSelect, Page, Panel, ProofLine, Quiet, SkillInput, useAction, useData, useTexts, Waiting } from '@/components/moat/kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function MyProof() {
  const words = useTexts(); const { t, skill, num, date, label } = words;
  const { data, error, reload } = useData('/api/v1/me/proof'); const { run, busy } = useAction(reload);
  const [chosen, setChosen] = useState<string[]>([]); const [who, setWho] = useState(''); const [days, setDays] = useState('30'); const [name, setName] = useState(true); const [identity, setIdentity] = useState(false); const [link, setLink] = useState('');
  const [ask, setAsk] = useState({ partner: '', skill: '', level: '3', message: '' }); const [named, setNamed] = useState(false);
  const share = async () => { const answer = await run('POST', '/api/v1/me/proof', { action: 'share', skills: chosen, label: who, days: Number(days), show_name: name, show_identity: identity }, ''); if (answer) { setLink(window.location.origin + answer.path); setWho(''); setChosen([]); } };
  const badge = async (id: string) => {
    const answer = await run('POST', '/api/v1/me/badge', { evidence_id: id, with_name: named }, t('Badge downloaded.')); if (!answer) return;
    const url = URL.createObjectURL(new Blob([answer.badge], { type: 'text/plain' })); const a = document.createElement('a'); a.href = url; a.download = answer.file; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <Page title={t('My proof')} description={t('Show what you can do, to whom you want, for as long as you want.')} actions={<Button variant="outline" size="sm" asChild><Link href="/my-proof/after-hire">{t('After hiring')}</Link></Button>}>
      {!data ? <Waiting error={error} /> : <>
        <Panel title={t('Share a proof link')} text={t('Anyone with the link can check the skills you choose. All proof of a chosen skill is shown. You can stop the link at any time.')}>
          {!data.skills.length ? <Quiet>{t('You have no skills yet. Add them to your profile first.')}</Quiet> : <>
            <fieldset><legend className="mb-2 text-[13px] font-medium">{t('Skills to show')}</legend><div className="grid gap-2 sm:grid-cols-2">{data.skills.map((row: any) => <Check key={row.skill_id} checked={chosen.includes(row.skill_id)} onChange={(on) => setChosen(on ? [...chosen, row.skill_id] : chosen.filter((x) => x !== row.skill_id))}><span className="font-medium">{skill(data.names, row.skill_id)}</span> <span className="text-muted-foreground">{t('Level {n} of 5', { n: num(row.level) })} · {t('{n}% certain', { n: num(Math.round(row.confidence * 100)) })}</span></Check>)}</div></fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Who is the link for?')} hint={t('Only you see this.')}><input className="field w-full" maxLength={80} value={who} onChange={(e) => setWho(e.target.value)} /></Field>
              <Field label={t('Works for')}><select className="field" value={days} onChange={(e) => setDays(e.target.value)}>{['7', '30', '90', '365'].map((n) => <option key={n} value={n}>{t('{n} days', { n })}</option>)}</select></Field>
            </div>
            <div className="space-y-2"><Check checked={name} onChange={setName}>{t('Show my name')}</Check>{data.identity && <Check checked={identity} onChange={setIdentity}>{t('Show that my identity was checked')}</Check>}</div>
            <Button size="sm" disabled={busy || !chosen.length || !who.trim()} onClick={share}>{t('Make the link')}</Button>
          </>}
          {link && <div role="status" className="space-y-2 rounded-md border p-3"><p className="text-[13px] font-medium">{t('Copy this link now. It is shown only once.')}</p><div className="flex gap-2"><input className="field min-w-0 flex-1" dir="ltr" readOnly aria-label={t('Copy this link now. It is shown only once.')} value={link} onFocus={(e) => e.target.select()} /><CopyButton value={link} /></div></div>}
          {!!data.shares.length && <div><h3 className="text-[13px] font-medium">{t('Your links')}</h3><Rows className="divide-y">{data.shares.map((row: any) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0"><span className="font-medium">{row.label}</span><span className="block text-xs text-muted-foreground">{row.skill_ids.map((x: string) => skill(data.names, x)).join(', ')} · {t('valid until {date}', { date: date(row.expires_at) })} · {t('Times opened: {n}', { n: num(row.views) })}</span></span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => run('DELETE', `/api/v1/me/proof?share=${row.id}`, undefined, t('Link stopped.'))}>{t('Stop')}</Button></li>))}</Rows></div>}
        </Panel>
        <Panel title={t('Ask a partner to confirm a skill')} text={t('A training centre or another approved partner that knows you can confirm your level.')}>
          {!data.partners.length ? <Quiet>{t('You are not linked with an approved partner yet.')}</Quiet> : (
            <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run('POST', '/api/v1/me/proof', { action: 'request', ...ask, partner: Number(ask.partner || data.partners[0].id) }, t('Request sent.'))) setAsk({ ...ask, skill: '', message: '' }); }}>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('Partner')}><select className="field w-full" value={ask.partner || data.partners[0].id} onChange={(e) => setAsk({ ...ask, partner: e.target.value })}>{data.partners.map((org: any) => <option key={org.id} value={org.id}>{org.name}</option>)}</select></Field>
                <Field label={t('Skill')}><SkillInput value={ask.skill} onChange={(value) => setAsk({ ...ask, skill: value })} /></Field>
                <Field label={t('Level')}><LevelSelect label={t('Level')} value={ask.level} onChange={(level) => setAsk({ ...ask, level })} /></Field>
              </div>
              <Field label={t('Message')}><input className="field w-full" maxLength={500} value={ask.message} onChange={(e) => setAsk({ ...ask, message: e.target.value })} /></Field>
              <Button size="sm" type="submit" disabled={busy || ask.skill.trim().length < 2}>{t('Send request')}</Button>
            </form>)}
          {!!data.requests.length && <Rows className="divide-y">{data.requests.map((row: any) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium">{skill(data.names, row.skill_id)}</span> <span className="text-muted-foreground">{t('Level {n} of 5', { n: num(row.level) })} · {row.organizations?.name}</span>{row.answer && <span className="block text-[13px]">{row.answer}</span>}</span>
              <span className="flex items-center gap-2"><Badge variant={row.status === 'confirmed' ? 'success' : row.status === 'declined' ? 'warning' : 'secondary'}>{label(row.status)}</Badge>{row.status === 'waiting' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run('DELETE', `/api/v1/me/proof?request=${row.id}`, undefined, t('Request taken back.'))}>{t('Take back')}</Button>}</span></li>))}</Rows>}
        </Panel>
        <Panel title={t('Badges')} text={t('Take a proof with you as an open badge. Other systems can check it without asking Trustedin about you.')}>
          {!data.badges_on ? <Quiet>{t('Badges are not switched on yet.')}</Quiet> : !data.badges.length ? <Quiet>{t('No proof can become a badge yet. It has to be checked by someone else.')}</Quiet> : <>
            <Check checked={named} onChange={setNamed}>{t('Put my name in the badge')}</Check>
            <Rows className="divide-y">{data.badges.map((row: any) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5"><div><p className="text-sm font-medium">{skill(data.names, row.skill_id)}</p><ul><ProofLine proof={row} words={words} /></ul></div><Button size="sm" variant="outline" disabled={busy} onClick={() => badge(row.id)}>{t('Download badge')}</Button></li>)}</Rows>
          </>}
        </Panel>
        <Panel title={t('Identity')} text={t('After the check, Trustedin keeps the result and the day, not your document.')}>
          {data.identity ? <p className="text-sm">{t('Your identity was checked on {date} by {name}.', { date: date(data.identity.on), name: label(data.identity.provider) })}</p>
            : <div className="flex flex-wrap items-center gap-3"><Quiet>{t('Your identity has not been checked yet.')}</Quiet><Button size="sm" variant="outline" asChild><Link href="/settings/verification">{t('Check my identity')}</Link></Button></div>}
        </Panel>
      </>}
    </Page>
  );
}
function CopyButton({ value }: { value: string }) {
  const { t } = useTexts(); const [done, setDone] = useState(false);
  return <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(value).then(() => setDone(true), () => undefined)}>{done ? t('Copied.') : t('Copy')}</Button>;
}
