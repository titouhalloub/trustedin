import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ShieldCheck, ShieldQuestion } from 'lucide-react';

type Invitation = {
  email: string;
  candidateName: string;
  claim: { type: string | null; title: string | null; organization: string | null; details: string | null };
  expiresAt: string;
};

type Outcome = { decision: 'approve' | 'decline'; credit: number; creditPaid: boolean; hasAccount: boolean };

export default function AcceptProfessionalVerificationPage() {
  const router = useRouter();
  const supabase = useSupabaseClient();
  const user = useUser();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [loadingInvitation, setLoadingInvitation] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (!token) {
      setPageError('This invitation link is missing its token.');
      setLoadingInvitation(false);
      return;
    }
    let cancelled = false;
    setLoadingInvitation(true);
    fetch('/api/verifications/professional/accept?token=' + encodeURIComponent(token))
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'This invitation could not be loaded.');
        return data as Invitation;
      })
      .then((data) => { if (!cancelled) setInvitation(data); })
      .catch((error: Error) => { if (!cancelled) setPageError(error.message); })
      .finally(() => { if (!cancelled) setLoadingInvitation(false); });
    return () => { cancelled = true; };
  }, [router.isReady, token]);

  // A verifier who now has a confirmed account takes ownership of confirmations given by email.
  useEffect(() => {
    if (!user?.email || !user.email_confirmed_at) return;
    fetch('/api/verifications/professional/claim', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.claimed > 0) setNotice(`Your ${d.claimed} confirmation${d.claimed === 1 ? '' : 's'} ${d.claimed === 1 ? 'is' : 'are'} now linked to your account${d.credits ? ` and ${d.credits} credits were added` : ''}.`);
      })
      .catch(() => {});
  }, [user?.id, user?.email, user?.email_confirmed_at]);

  const respond = useCallback(async (decision: 'approve' | 'decline') => {
    if (!token) return;
    setDecisionLoading(true);
    setPageError('');
    try {
      const response = await fetch('/api/verifications/professional/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, decision, name, title }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not submit your response.');
      setOutcome({ decision, credit: data.credit || 0, creditPaid: !!data.creditPaid, hasAccount: !!data.hasAccount });
    } catch (error: any) {
      setPageError(error.message || 'Could not submit your response.');
    } finally {
      setDecisionLoading(false);
    }
  }, [token, name, title]);

  // Optional: create (or sign in to) an account with the invited email to get full verifier status.
  const authenticate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!invitation || !token) return;
    setAuthLoading(true);
    setPageError('');
    setNotice('');
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: invitation.email, password });
        if (error) throw error;
      } else {
        const redirectUrl = window.location.origin + '/professional-verification/accept?token=' + encodeURIComponent(token);
        const { data, error } = await supabase.auth.signUp({ email: invitation.email, password, options: { emailRedirectTo: redirectUrl } });
        if (error) throw error;
        if (!data.session) setNotice('Check your email to confirm your account. Your confirmation will be linked to it automatically.');
      }
    } catch (error: any) {
      setPageError(error.message || 'Could not authenticate.');
    } finally {
      setAuthLoading(false);
    }
  };

  if (loadingInvitation) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  const credit = outcome?.credit || 2;

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="mx-auto max-w-xl">
        <a href="/" className="mb-6 block text-center text-3xl font-extrabold text-blue-600">TrustedIn</a>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-blue-600" />
              Professional verification request
            </CardTitle>
            <CardDescription>
              No account needed. Review the claim and confirm it only if you can genuinely vouch for it. Opening this link does not verify anything by itself.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {pageError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{pageError}</p>}
            {notice && <p role="status" className="rounded-md bg-blue-50 p-3 text-sm text-blue-800">{notice}</p>}
            {invitation && (
              <>
                <div className="rounded-lg border bg-white p-4 space-y-2">
                  <p className="text-sm text-muted-foreground">{invitation.candidateName} asks you to verify:</p>
                  <p className="font-semibold">{invitation.claim.title || 'Professional profile entry'}</p>
                  {invitation.claim.organization && <p>{invitation.claim.organization}</p>}
                  {invitation.claim.details && <p className="text-sm text-muted-foreground">{invitation.claim.details}</p>}
                  <p className="text-xs text-muted-foreground">Invitation sent to {invitation.email}</p>
                </div>

                {outcome ? (
                  <div className="space-y-4">
                    <div className="space-y-2 text-center py-2">
                      <ShieldCheck className="mx-auto h-10 w-10 text-green-600" />
                      <p className="font-semibold">{outcome.decision === 'approve' ? 'Verification confirmed' : 'Request declined'}</p>
                      <p className="text-sm text-muted-foreground">Thank you for helping make professional claims more trustworthy.</p>
                      {outcome.creditPaid && <p className="text-sm text-green-700">You earned {outcome.credit} credits.</p>}
                    </div>
                    {outcome.decision === 'approve' && !outcome.hasAccount && !user && (
                      <form onSubmit={authenticate} className="space-y-3 rounded-lg border bg-white p-4">
                        <p className="font-medium">Want full verifier status? (optional)</p>
                        <p className="text-sm text-muted-foreground">
                          Create a free TrustedIn account with {invitation.email}. Your confirmation is linked to it, you collect {credit} credits, and your own confirmations carry more weight.
                        </p>
                        <div className="space-y-2">
                          <Label htmlFor="password">Password</Label>
                          <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} />
                        </div>
                        <Button className="w-full" type="submit" disabled={authLoading}>
                          {authLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          {authMode === 'signup' ? 'Create free account' : 'Sign in'}
                        </Button>
                        <p className="text-center text-sm text-muted-foreground">
                          {authMode === 'signup' ? 'Already a member?' : 'New to TrustedIn?'}{' '}
                          <button type="button" className="font-medium text-blue-600 underline" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setPageError(''); setNotice(''); }}>
                            {authMode === 'signup' ? 'Sign in' : 'Create an account'}
                          </button>
                        </p>
                      </form>
                    )}
                    <Button className="w-full" variant="outline" onClick={() => router.push('/')}>Continue to TrustedIn</Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="verifier-name">Your full name</Label>
                      <Input id="verifier-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="verifier-title">Your role and how you know {invitation.candidateName} (optional)</Label>
                      <Input id="verifier-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="e.g. HR manager at the company; direct manager" />
                    </div>
                    <Button className="w-full" disabled={decisionLoading || name.trim().length < 2} onClick={() => respond('approve')}>
                      {decisionLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                      I confirm this claim
                    </Button>
                    <Button className="w-full" variant="outline" disabled={decisionLoading} onClick={() => respond('decline')}>
                      <ShieldQuestion className="mr-2 h-4 w-4" /> I can't verify this claim
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
