import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { area, useT } from './kit';

/** One request for a second look, with the answer form for a person who did not make the first decision. */
export function AppealAnswer({ appeal, busy, onAnswer }: { appeal: any; busy: boolean; onAnswer: (status: 'upheld' | 'dismissed', answer: string) => void }) {
  const { t, label, date } = useT(); const [answer, setAnswer] = useState('');
  const open = !appeal.status || appeal.status === 'open';
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-3"><span className="font-medium">{label(`subject_${appeal.subject}`)}</span><Badge variant={appeal.late ? 'destructive' : open ? 'warning' : 'secondary'}>{open ? t('Answer by {date}', { date: date(appeal.due_on) }) : label(`appeal_${appeal.status}`)}</Badge></div>
      <p dir="auto" className="whitespace-pre-wrap">{appeal.message}</p>
      {appeal.answer && <p dir="auto" className="text-muted-foreground">{appeal.answer}</p>}
      {open && (appeal.yours ? <p className="text-[13px] text-muted-foreground">{t('You made the first decision, so a colleague has to answer.')}</p> : (
        <div className="max-w-xl space-y-2">
          <textarea className={area} dir="auto" aria-label={t('Your answer')} placeholder={t('Your answer')} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={3000} />
          <div className="flex gap-2"><Button size="sm" disabled={busy || answer.trim().length < 10} onClick={() => onAnswer('upheld', answer)}>{t('They are right')}</Button><Button size="sm" variant="outline" disabled={busy || answer.trim().length < 10} onClick={() => onAnswer('dismissed', answer)}>{t('Keep the decision')}</Button></div>
        </div>
      ))}
    </li>
  );
}
