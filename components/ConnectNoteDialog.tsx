import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useVisitorT } from '@/components/platform/visitor';

interface ConnectNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name?: string | null;
  loading?: boolean;
  onSend: (note: string) => void;
}

// A short personal note makes an invitation far more likely to be accepted and adds to the
// sender's outreach score. Sending without a note stays possible.
export function ConnectNoteDialog({ open, onOpenChange, name, loading, onSend }: ConnectNoteDialogProps) {
  const { t } = useVisitorT();
  const [note, setNote] = useState('');
  const trimmed = note.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Connect with {name}', { name: name || t('this person') })}</DialogTitle>
          <DialogDescription>
            {t('Add a note saying who you are and why you are reaching out. Invitations with a note are accepted more often.')}
          </DialogDescription>
        </DialogHeader>
        <Textarea aria-label={t('Your note')}
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 300))}
          placeholder={t('Hi, I saw your work on... and would love to connect.')}
          rows={4}
        />
        <p className="text-end text-xs text-muted-foreground">{note.length}/300</p>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" disabled={loading} onClick={() => onSend('')}>
            {t('Send without a note')}
          </Button>
          <Button disabled={loading || trimmed.length < 10} onClick={() => onSend(trimmed)}>
            {t('Send with note')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
