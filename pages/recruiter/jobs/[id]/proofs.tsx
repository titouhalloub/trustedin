import { Rows } from '@/components/motion';
import { useRouter } from 'next/router';
import { Page, Panel, ProofLine, Quiet, useAction, useData, useTexts, Waiting, type PublicProof } from '@/components/moat/kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function JobProofs() {
  const { query, isReady } = useRouter(); const words = useTexts(); const { t, num, skill, label } = words; const url = isReady ? `/api/v1/jobs/${query.id}/proofs` : null; const { data, error, reload } = useData(url); const { run, busy } = useAction(reload);
  return (
    <Page title={t('Proofs from elsewhere')} description={data?.job.title} back={{ href: `/recruiter/jobs/${query.id}/applicants`, label: t('Applicants') }}>
      {!data ? <Waiting error={error} /> : <>
        <Panel title={data.share === null ? t('Proofs from elsewhere') : t('{n}% of proofs accepted for this job', { n: num(data.share) })} text={<>{t('These applicants already proved a skill you need. Accept the proof, or test again.')} {t('Accepting a proof does not hire anyone. The decision still needs a person and a reason.')}</>}>{!data.people.length && <Quiet>{t('No applicant has a strong proof from elsewhere yet.')}</Quiet>}</Panel>
        {data.people.map((person: any) => (
          <Panel key={person.id} title={person.name}><Rows className="divide-y">{person.skills.map((row: any) => (
            <li key={row.skill_id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="space-y-1"><p className="text-sm font-medium">{skill(data.names, row.skill_id)} <span className="font-normal text-muted-foreground">{t('You need level {n}', { n: num(row.needed) })}</span></p>{row.proofs.length ? <ul className="space-y-1">{row.proofs.map((proof: PublicProof, i: number) => <ProofLine key={i} proof={proof} words={words} />)}</ul> : <Quiet>{t('Not proven from elsewhere any more')}</Quiet>}</div>
              <div className="flex flex-wrap items-center gap-2">{row.choice && <Badge variant={row.choice.choice === 'accepted' ? 'success' : 'secondary'}>{label(row.choice.choice)}</Badge>}
                {!!row.proofs.length && ([['accepted', t('Accept the proof')], ['retested', t('Test again')]] as const).filter(([choice]) => choice !== row.choice?.choice).map(([choice, name]) => <Button key={choice} size="sm" variant="outline" disabled={busy} aria-label={`${name}: ${person.name}, ${skill(data.names, row.skill_id)}`} onClick={() => run('POST', url!, { person: person.id, skill: row.skill_id, choice })}>{name}</Button>)}</div></li>))}</Rows></Panel>))}
      </>}
    </Page>
  );
}
