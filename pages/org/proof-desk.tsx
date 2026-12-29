import { Rows } from '@/components/motion';
import { useState } from 'react';
import { Check, Field, LevelSelect, NoOrg, Page, Panel, Quiet, SkillInput, useAction, useData, useOrg, useTexts, Waiting } from '@/components/moat/kit';
import OrgNav from '@/components/org/OrgNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const API = '/api/v1/org/proof-desk'; const NOW = new Date(); const TODAY = NOW.toISOString().slice(0, 10);
export default function ProofDesk() {
  const { t, num, skill, date } = useTexts(); const { org, none, error: orgError } = useOrg(); const [year, setYear] = useState(NOW.getFullYear());
  const { data, error, reload } = useData(org && `${API}?org=${org.id}&year=${year}`); const { run, busy } = useAction(reload);
  const [bulk, setBulk] = useState({ skill: '', level: '3', observed_on: TODAY, months: '24' }); const [chosen, setChosen] = useState<Record<string, string>>({}); const [find, setFind] = useState(''); const [problems, setProblems] = useState<{ person_id: string; error: string }[]>([]);
  const [reason, setReason] = useState<{ id: string; text: string } | null>(null); const [count, setCount] = useState(50);
  const confirm = async (body: object) => { const answer = await run('POST', API, { organization_id: org!.id, ...body }, ''); if (answer) setProblems(answer.problems); return answer; };
  const [confirmed, setConfirmed] = useState<number | null>(null);
  const many = async () => { const answer = await confirm({ ...bulk, months: Number(bulk.months), rows: Object.entries(chosen).map(([person_id, level]) => ({ person_id, level: Number(level || bulk.level) })) }); if (answer) { setConfirmed(answer.confirmed); setChosen(Object.fromEntries(answer.problems.map((row: any) => [row.person_id, chosen[row.person_id] || '']))); } };
  const people: any[] = data?.people.filter((person: any) => person.name.toLowerCase().includes(find.trim().toLowerCase())) || []; const picked = Object.keys(chosen).length;
  const nameOf = (id: string) => data?.people.find((person: any) => person.id === id)?.name || t('Member'); const soon = (end: string | null) => !!end && Date.parse(end) < Date.now() + 60 * 86400000;
  const share = (value: any) => (!value ? '–' : value.bound === 'under' ? t('under {n}%', { n: value.value }) : value.bound === 'over' ? t('over {n}%', { n: value.value }) : t('about {n}%', { n: value.value }));
  const askReason = (id: string, method: string, body: object, done: string) => reason?.id === id && (
    <form className="flex w-full flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(method, API, { organization_id: org!.id, ...body, reason: reason.text, answer: reason.text }, done)) setReason(null); }}>
      <Field label={t('Reason for the person')}><input autoFocus className="field w-72" maxLength={300} value={reason.text} onChange={(e) => setReason({ id, text: e.target.value })} /></Field><Button size="sm" type="submit" disabled={busy || reason.text.trim().length < 5}>{t('Save')}</Button><Button size="sm" variant="ghost" type="button" onClick={() => setReason(null)}>{t('Cancel')}</Button></form>);
  return (
    <Page title={t('Partner desk')} description={t('Confirm what your people can do, many at a time.')} nav={<OrgNav />}>
      {none ? <NoOrg /> : !data ? <Waiting error={orgError || error} /> : <>
        <Panel title={t('Requests')}>{!data.requests.length ? <Quiet>{t('No requests are waiting.')}</Quiet> : <Rows className="divide-y">{data.requests.map((row: any) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium">{row.name}</span> · {skill(data.names, row.skill_id)} · {t('Level {n} of 5', { n: num(row.level) })}{row.message && <span className="block text-[13px] text-muted-foreground">{row.message}</span>}</span>
            <span className="flex gap-2"><Button size="sm" disabled={busy} onClick={async () => { const answer = await confirm({ rows: [{ person_id: row.person_id, skill: row.skill_id, level: row.level, request_id: row.id }] }); if (answer) setConfirmed(answer.confirmed); }}>{t('Confirm')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setReason({ id: row.id, text: '' })}>{t('Decline')}</Button></span>{askReason(row.id, 'PATCH', { request_id: row.id }, t('Saved.'))}</li>))}</Rows>}
        </Panel>
        <Panel title={t('Confirm many people')} text={t('Only confirm what you have seen yourselves. Each person is told.')}>
          {!data.people.length ? <Quiet>{t('Nobody is linked with you yet. Import people or ask members to link first.')}</Quiet> : <>
            <div className="grid gap-4 sm:grid-cols-4"><Field label={t('Skill')}><SkillInput value={bulk.skill} onChange={(value) => setBulk({ ...bulk, skill: value })} /></Field><Field label={t('Level')}><LevelSelect label={t('Level')} value={bulk.level} onChange={(level) => setBulk({ ...bulk, level })} /></Field>
              <Field label={t('Checked on')}><input type="date" className="field w-full" max={TODAY} value={bulk.observed_on} onChange={(e) => setBulk({ ...bulk, observed_on: e.target.value })} /></Field><Field label={t('Valid for')}><select className="field" value={bulk.months} onChange={(e) => setBulk({ ...bulk, months: e.target.value })}>{['12', '24', '36', '60'].map((n) => <option key={n} value={n}>{t('{n} months', { n })}</option>)}</select></Field></div>
            <div className="flex flex-wrap items-end gap-3"><Field label={t('Find a person')}><input className="field" value={find} onChange={(e) => setFind(e.target.value)} /></Field><Button size="sm" variant="outline" onClick={() => setChosen({ ...Object.fromEntries(people.slice(0, 200).map((person) => [person.id, ''])), ...chosen })}>{t('Choose all shown')}</Button></div>
            <Rows aria-label={t('People')} className="max-h-80 divide-y overflow-y-auto rounded-md border px-3">{people.slice(0, 200).map((person) => (
              <li key={person.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5"><Check checked={person.id in chosen} onChange={(on) => { const next = { ...chosen }; if (on) next[person.id] = ''; else delete next[person.id]; setChosen(next); }}>{person.name}</Check>{person.id in chosen && <LevelSelect label={`${t('Level')}: ${person.name}`} value={chosen[person.id] || bulk.level} onChange={(level) => setChosen({ ...chosen, [person.id]: level })} />}</li>))}</Rows>
            <Button size="sm" disabled={busy || !picked || picked > 200 || bulk.skill.trim().length < 2 || !bulk.observed_on} onClick={many}>{t('Confirm people ({n})', { n: num(picked) })}</Button></>}
          <div role="status" className="text-sm">{confirmed !== null && <p>{t('Confirmed: {n}', { n: num(confirmed) })}</p>}{!!problems.length && <ul className="mt-1 text-red-700">{problems.map((row) => <li key={row.person_id}>{nameOf(row.person_id)}: {t(row.error)}</li>)}</ul>}</div>
        </Panel>
        <Panel title={t('Proofs you gave')}>{!data.proofs.length ? <Quiet>{t('You have not confirmed anyone yet.')}</Quiet> : <><Rows className="divide-y">{data.proofs.slice(0, count).map((row: any) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium">{row.name}</span> · {row.skill_id ? skill(data.names, row.skill_id) : row.title}{row.level && <> · <bdi dir="ltr">{row.level}</bdi></>}<span className="block text-xs text-muted-foreground">{date(row.observed_on || row.created_at)} · {row.expires_at ? t('valid until {date}', { date: date(row.expires_at) }) : t('No end date')}</span></span>
            <span className="flex items-center gap-2">{soon(row.expires_at) && <Badge variant="warning">{t('Ends within 60 days')}</Badge>}<Button size="sm" variant="ghost" disabled={busy} onClick={() => setReason({ id: row.id, text: '' })}>{t('Withdraw')}</Button></span>{askReason(row.id, 'DELETE', { id: row.id }, t('Proof withdrawn.'))}</li>))}</Rows>{data.proofs.length > count && <Button size="sm" variant="outline" onClick={() => setCount(count + 100)}>{t('Show more')}</Button>}</>}
        </Panel>
        <Panel title={t('How your people are doing')} text={t('Only people who agreed are counted. Groups under ten are hidden and all figures are rounded.')} actions={<select className="field" aria-label={t('Year')} value={year} onChange={(e) => setYear(Number(e.target.value))}>{[0, 1, 2, 3].map((n) => <option key={n}>{NOW.getFullYear() - n}</option>)}</select>}>
          {!data.results.length ? <Quiet>{t('Not enough people for this year yet.')}</Quiet> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-[13px] text-muted-foreground">{[t('Skill'), t('People'), t('Applied'), t('Interviewed'), t('Hired'), t('Still there after 90 days')].map((head) => <th key={head} scope="col" className="py-2 pe-4 text-start font-medium">{head}</th>)}</tr></thead>
            <tbody>{[...data.results].sort((a: any, b: any) => Number(!!a.skill_id) - Number(!!b.skill_id) || b.people - a.people).map((row: any) => <tr key={row.skill_id || 'all'} className="border-b last:border-0"><th scope="row" className="py-2 pe-4 text-start font-medium">{row.skill_id ? skill(data.names, row.skill_id) : t('Everyone')}</th><td className="pe-4">{t('{n} or more', { n: num(row.people) })}</td>{['applied', 'interviewed', 'hired', 'kept_90'].map((key) => <td key={key} className="whitespace-nowrap pe-4">{share(row[key])}</td>)}</tr>)}</tbody></table></div>}
        </Panel>
      </>}
    </Page>
  );
}
