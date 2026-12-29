import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { REPORT_REASONS, type ReportTarget } from '@/lib/safety';
import { useVisitorT } from '@/components/platform/visitor';

export function ReportDialog({ target, onClose }: { target: { type: ReportTarget; id: string | number; label: string } | null; onClose: () => void }) {
  const { t } = useVisitorT();
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { setReason(''); setDetails(''); onClose(); };
  const send = async () => {
    if (!target) return;
    setBusy(true);
    const response = await fetch('/api/safety/report', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType: target.type, targetId: target.id, reason, details }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      toast({ title: t('Report sent'), description: t('Our team will look at it. The other person is not told who reported.') });
      return close();
    }
    const answer = await response?.json().catch(() => null);
    toast({ variant: 'destructive', title: t('Report not sent'), description: t(answer?.error || 'Please try again.') });
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Report {label}', { label: target?.label || '' })}</DialogTitle>
          <DialogDescription>{t('What is wrong with it?')}</DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="sr-only">{t('Reason')}</legend>
          {REPORT_REASONS.map((option) => (
            <label key={option.value} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md border px-3 text-sm has-[:checked]:border-primary">
              <input type="radio" name="report-reason" value={option.value} checked={reason === option.value} onChange={() => setReason(option.value)} />
              {t(option.label)}
            </label>
          ))}
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="report-details">{t('Details (optional)')}</Label>
          <Textarea id="report-details" value={details} maxLength={1000} rows={3} onChange={(e) => setDetails(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>{t('Cancel')}</Button>
          <Button onClick={send} disabled={!reason || busy}>{busy ? t('Sending…') : t('Send report')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
