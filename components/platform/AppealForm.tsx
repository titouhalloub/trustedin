import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { area, useSend, useT } from './kit';

/** "Ask for another look", next to anything that affects the member. */
export function AppealForm({ subject, refId, onSent }: { subject: 'skill' | 'match' | 'trust' | 'decision' | 'assessment'; refId?: string | number; onSent?: () => void }) {
  const { t, date } = useT(); const { run, busy } = useSend();
  const [open, setOpen] = useState(false); const [message, setMessage] = useState(''); const [due, setDue] = useState('');
  if (due) return <p className="text-[13px] text-muted-foreground">{t('Sent. Another person will answer by {date}.', { date: date(due) })}</p>;
  if (!open) return <button type="button" className="text-[13px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setOpen(true)}>{t('Something wrong? Ask for another look')}</button>;
  return (
    <form className="max-w-xl space-y-2" onSubmit={async (e) => { e.preventDefault(); const answer = await run('POST', '/api/v1/me/appeals', { subject, ref: refId, message }); if (answer) { setDue(answer.due_on); onSent?.(); } }}>
      <textarea className={area} dir="auto" required minLength={10} maxLength={3000} value={message} onChange={(e) => setMessage(e.target.value)} aria-label={t('What should we look at again?')} placeholder={t('What should we look at again?')} />
      <div className="flex gap-2"><Button size="sm" disabled={busy}>{t('Send')}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>{t('Cancel')}</Button></div>
    </form>
  );
}
