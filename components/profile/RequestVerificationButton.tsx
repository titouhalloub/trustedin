import { useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Send } from 'lucide-react';
import { INVITATION_VALID_DAYS } from '@/lib/professionalInvitations';

interface RequestVerificationButtonProps {
  relatedEntityId: string;
}

export default function RequestVerificationButton({ relatedEntityId }: RequestVerificationButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [verifierEmail, setVerifierEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [canReplace, setCanReplace] = useState(false);
  const { toast } = useToast();
  const supabase = useSupabaseClient();
  const [mode, setMode] = useState<'member' | 'email'>('member');
  const [memberQuery, setMemberQuery] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Search TrustedIn members as the candidate types.
  useEffect(() => {
    if (mode !== 'member' || memberQuery.trim().length < 2) { setMembers([]); return; }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_verifier_members', { p_query: memberQuery.trim() });
      if (!cancelled) { setMembers((data as any[]) || []); setSearching(false); }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [memberQuery, mode, supabase]);

  const requestMember = async (member: any) => {
    const { error } = await supabase.rpc('request_member_verification', { p_verifier: member.id, p_entity: relatedEntityId });
    if (error) {
      const m = error.message || '';
      const text = m.includes('REQUEST_ALREADY_PENDING') ? 'A request to this member is already pending.'
        : m.includes('ALREADY_VERIFIED') ? 'This member already verified this entry.'
        : m.includes('TOO_MANY_PENDING') ? 'You have too many pending requests. Wait for answers first.'
        : 'Could not send the request.';
      toast({ variant: 'destructive', title: 'Request failed', description: text });
      return;
    }
    setSentTo(member.full_name || member.username || 'the member');
    toast({ title: 'Request sent', description: 'They will see it in their verification inbox.' });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await requestInvitation(false);
  };

  const requestInvitation = async (replace: boolean) => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/verifications/professional/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verifier_email: verifierEmail,
          related_entity_id: relatedEntityId,
          replace,
        }),
      });

      const result = await response.json();
      if (response.status === 409 && result.canReplace) {
        setCanReplace(true);
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Could not send the invitation.');
      setCanReplace(false);

      if (result.inApp) {
        setSentTo(verifierEmail.trim());
        toast({ title: 'Request sent', description: 'They will see it in their TrustedIn verification inbox.' });
        return;
      }
      setSentTo(verifierEmail.trim());
      toast({ title: 'Invitation email sent', description: `The link is only sent to the verifier. It is valid for ${INVITATION_VALID_DAYS} days.` });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Invitation failed',
        description: error.message || 'Could not send the invitation.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => { setVerifierEmail(''); setCanReplace(false); setMode('member'); setMemberQuery(''); setMembers([]); setSentTo(null); setIsOpen(true); }}>
        Request Verification
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Professional Verification</DialogTitle>
            <DialogDescription>
              Enter the work email of a manager, colleague, or HR representative who can verify this experience or education entry. We email them a secure link. For the confirmation to mean something, only they receive it.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant={mode === 'member' ? 'default' : 'outline'} onClick={() => setMode('member')}>TrustedIn member</Button>
            <Button type="button" size="sm" variant={mode === 'email' ? 'default' : 'outline'} onClick={() => setMode('email')}>Invite by email</Button>
          </div>
          {mode === 'member' && (
            <div className="grid gap-3 py-4">
              {sentTo ? (
                <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">Request sent to {sentTo}. They can approve it from their verification inbox. Members who are verified themselves give your profile the most weight.</p>
              ) : (
                <>
                  <Label htmlFor="member-search">Find a TrustedIn member who can vouch for this entry</Label>
                  <Input id="member-search" value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder="Name or username" autoComplete="off" />
                  {searching && <p className="text-sm text-muted-foreground">Searching...</p>}
                  <ul className="space-y-2">
                    {members.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{m.full_name || m.username}{m.verification_level === 'verified' && <span className="ml-2 text-xs text-green-700">Verified</span>}</p>
                          <p className="truncate text-xs text-muted-foreground">{m.headline || m.location || '@' + m.username}</p>
                        </div>
                        <Button type="button" size="sm" onClick={() => requestMember(m)}>Request</Button>
                      </li>
                    ))}
                  </ul>
                  {!searching && memberQuery.trim().length >= 2 && members.length === 0 && (
                    <p className="text-sm text-muted-foreground">No member found. Switch to "Invite by email" to invite them.</p>
                  )}
                </>
              )}
            </div>
          )}
          {mode === 'email' && (sentTo ? (
            <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">Request sent to {sentTo}.</p>
          ) : (
          <form onSubmit={handleSubmit}>
            <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="verifier-email" className="text-right">Professional email</Label>
                  <Input
                    id="verifier-email"
                    type="email"
                    value={verifierEmail}
                    onChange={(event) => { setVerifierEmail(event.target.value); setCanReplace(false); }}
                    className="col-span-3"
                    placeholder="manager@company.com"
                    required
                  />
                </div>
              {canReplace && (
                <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                  This person already has an unanswered invitation. You can send a new email. The old link will stop working.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => { setIsOpen(false); }}>Close</Button>
              {canReplace && (
                <Button type="button" disabled={isLoading} onClick={() => requestInvitation(true)}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send a new email
                </Button>
              )}
              {!canReplace && (
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  Send invitation
                </Button>
              )}
            </DialogFooter>
          </form>
          ))}
          {mode === 'member' && <DialogFooter><Button type="button" variant="secondary" onClick={() => setIsOpen(false)}>Close</Button></DialogFooter>}
        </DialogContent>
      </Dialog>
    </>
  );
}
