import Logo from '@/components/Logo';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { useLang } from '@/lib/useLang';
import { SHARE_LANGS } from '@/lib/shareI18n';
import { acceptT } from '@/lib/pageI18n';
import { rememberNextPath } from '@/lib/routes';
import { useVisitorT } from '@/components/platform/visitor';

type Invitation = {
  email: string;
  candidateName: string;
  claim: { type: string | null; title: string | null; organization: string | null; details: string | null };
  expiresAt: string;
};

type Outcome = { decision: 'approve' | 'decline'; credit: number; creditPaid: boolean; hasAccount: boolean };

export default function AcceptProfessionalVerificationPage() {
  const { t } = useVisitorT();
  const router = useRouter();
  const supabase = useSupabaseClient();
  const [lang, setLang] = useLang();
  const L = acceptT(lang);
  const user = useUser();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [pageError, setPageError] = useState('');
  const [alreadyUsed, setAlreadyUsed] = useState(false);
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
      setLoadingInvitation(false);
      return;
    }
    let cancelled = false;
    setLoadingInvitation(true);
    fetch('/api/verifications/professional/accept?token=' + encodeURIComponent(token))
      .then(async (response) => {
        const data = await response.json();
        // 409: the confirmation was already recorded (for example the verifier just confirmed their new account by email).
        if (response.status === 409) { if (!cancelled) setAlreadyUsed(true); return null; }
        if (!response.ok) throw new Error(data.error || L.loadFail);
        return data as Invitation;
      })
      .then((data) => { if (!cancelled && data) setInvitation(data); })
      .catch((error: Error) => { if (!cancelled) setPageError(t(error.message)); })
      .finally(() => { if (!cancelled) setLoadingInvitation(false); });
    return () => { cancelled = true; };
  }, [router.isReady, token]);

  // A verifier who now has a confirmed account takes ownership of confirmations given by email.
  useEffect(() => {
    if (!user?.email || !user.email_confirmed_at) return;
    fetch('/api/verifications/professional/claim', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.claimed > 0) setNotice(L.linked(d.claimed, d.credits || 0));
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
      if (!response.ok) throw new Error(data.error || L.submitFail);
      setOutcome({ decision, credit: data.credit || 0, creditPaid: !!data.creditPaid, hasAccount: !!data.hasAccount });
    } catch (error: any) {
      setPageError(t(error.message) || L.submitFail);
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
        // Returns through the server-side callback, which exchanges the code in one step and then lands back on this invitation.
        rememberNextPath('/professional-verification/accept?token=' + encodeURIComponent(token));
        const redirectUrl = window.location.origin + '/auth/callback';
        const { data, error } = await supabase.auth.signUp({ email: invitation.email, password, options: { emailRedirectTo: redirectUrl } });
        if (error) throw error;
        if (!data.session) setNotice(L.confirmEmail);
      }
    } catch (error: any) {
      setPageError(t(error.message) || L.authFail);
    } finally {
      setAuthLoading(false);
    }
  };

  if (loadingInvitation) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-background px-4 py-12">
      <div className="mx-auto max-w-xl">
        <div className="mb-2 flex justify-end gap-2 text-sm">
          {SHARE_LANGS.map(([code, name]) => <button key={code} type="button" lang={code} aria-pressed={lang === code} className={lang === code ? 'font-semibold underline' : 'text-muted-foreground'} onClick={() => setLang(code)}>{name}</button>)}
        </div>
        <div className="mb-6 flex justify-center"><Logo /></div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {L.title}
            </CardTitle>
            <CardDescription>
              {L.intro}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {(pageError || (router.isReady && !token)) && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">{token ? t(pageError) : L.missingToken}</p>}
            {notice && <p role="status" className="rounded-md bg-blue-50 p-3 text-sm text-blue-900">{t(notice)}</p>}
            {alreadyUsed && !invitation && (
              <div className="space-y-4 text-center py-2">
                <ShieldCheck aria-hidden className="mx-auto h-6 w-6 text-success" />
                <p className="text-sm text-muted-foreground">{L.used}</p>
                {user && <p className="text-sm text-muted-foreground">{L.usedSignedIn}</p>}
                <Button className="w-full" onClick={() => router.push(user ? '/feed' : '/auth')}>{user ? L.continue : L.signIn}</Button>
              </div>
            )}
            {invitation && (
              <>
                <div className="space-y-1.5 rounded-md bg-muted p-4">
                  <p className="text-sm text-muted-foreground">{L.asks(invitation.candidateName)}</p>
                  <p className="font-semibold">{invitation.claim.title || L.entry}</p>
                  {invitation.claim.organization && <p>{invitation.claim.organization}</p>}
                  {invitation.claim.details && <p className="text-sm text-muted-foreground"><bdi dir={/^\d/.test(invitation.claim.details) ? 'ltr' : 'auto'}>{invitation.claim.details}</bdi></p>}
                  <p className="text-xs text-muted-foreground">{L.sentTo(invitation.email)}</p>
                </div>

                {outcome ? (
                  <div className="space-y-4">
                    <div className="space-y-2 text-center py-2">
                      <ShieldCheck className="mx-auto h-10 w-10 text-success" />
                      <p className="font-semibold">{outcome.decision === 'approve' ? L.confirmed : L.declined}</p>
                      <p className="text-sm text-muted-foreground">{L.thanks}</p>
                      {outcome.creditPaid && <p className="text-sm text-success">{L.earned(outcome.credit)}</p>}
                    </div>
                    {!outcome.hasAccount && !user && (
                      <form onSubmit={authenticate} className="space-y-3 rounded-md border p-4">
                        <p className="font-medium">{L.fullStatus}</p>
                        <p className="text-sm text-muted-foreground">
                          {L.createAccountText(invitation.email, outcome.credit)}
                        </p>
                        <div className="space-y-2">
                          <Label htmlFor="password">{L.password}</Label>
                          <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} />
                        </div>
                        <Button className="w-full" type="submit" disabled={authLoading}>
                          {authLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                          {authMode === 'signup' ? L.createFree : L.signIn}
                        </Button>
                        <p className="text-center text-sm text-muted-foreground">
                          {authMode === 'signup' ? L.already : L.newTo}{' '}
                          <button type="button" className="font-medium text-link underline" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setPageError(''); setNotice(''); }}>
                            {authMode === 'signup' ? L.signIn : L.createAccount}
                          </button>
                        </p>
                      </form>
                    )}
                    <Button className="w-full" variant="outline" onClick={() => router.push('/')}>{L.continue}</Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="verifier-name">{L.yourName}</Label>
                      <Input id="verifier-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="verifier-title">{L.yourRole(invitation.candidateName)}</Label>
                      <Input id="verifier-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={L.rolePlaceholder} />
                    </div>
                    <Button className="w-full" disabled={decisionLoading || name.trim().length < 2} onClick={() => respond('approve')}>
                      {decisionLoading ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="me-2 h-4 w-4" />}
                      {L.confirm}
                    </Button>
                    <Button className="w-full" variant="outline" disabled={decisionLoading} onClick={() => respond('decline')}>
                      <ShieldQuestion className="me-2 h-4 w-4" /> {L.cannot}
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
