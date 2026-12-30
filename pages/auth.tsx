import { Enter, Fold } from '@/components/motion';
import Logo from '@/components/Logo';
import Head from 'next/head';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReloadIcon } from '@radix-ui/react-icons';
import { VisitorLanguage, rich, useVisitorT } from '@/components/platform/visitor';
import { getBaseUrl } from '@/lib/baseUrl';
import { DEFAULT_SIGNED_IN_PATH, rememberNextPath, safeRedirectPath } from '@/lib/routes';
import { Eye, EyeOff, Linkedin } from "lucide-react";

function GoogleLogo() {
  return (
    <svg className="me-2 h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

export default function AuthPage() {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { t, lang, dir } = useVisitorT();
  const supabase = useSupabaseClient();

  const nextPath = safeRedirectPath(router.query.redirect);
  const hasNext = nextPath !== DEFAULT_SIGNED_IN_PATH;

  // Open the right tab for "Create my account" links and show why a Google, LinkedIn or email link failed.
  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.view === 'sign_up') setTab('signup');
    if (typeof router.query.error === 'string') {
      setError(router.query.error === 'not_signed_in' ? 'Please sign in first.' : router.query.error.slice(0, 300));
    }
  }, [router.isReady, router.query.view, router.query.error]);

  useEffect(() => {
    // Capture referral code from URL (e.g., /auth?ref=xyz) and store it in localStorage.
    if (router.query.ref && typeof router.query.ref === 'string') {
      localStorage.setItem('referral_code', router.query.ref);
    }
  }, [router.query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      rememberNextPath(hasNext ? nextPath : null);
      if (tab === 'login') {
        const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
        if (loginError) throw loginError;
        // Links answers given by email while signed out. Not waited for, and harmless if it fails.
        fetch('/api/verifications/professional/claim', { method: 'POST', keepalive: true }).catch(() => {});
      } else {
        // ✅ Confirm password match
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          setLoading(false);
          return;
        }
        if (password.length < 8) {
          setError('Use a password with at least 8 characters.');
          setLoading(false);
          return;
        }

        // ✅ Signup
        const referralCode = localStorage.getItem('referral_code');
        const signUpOptions: {
          emailRedirectTo: string;
          data?: { [key: string]: any };
        } = {
          emailRedirectTo: `${getBaseUrl()}/auth/callback`,
        };

        if (referralCode) {
          signUpOptions.data = { referral_code: referralCode };
        }

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: signUpOptions,
        });
 
        if (signUpError) throw signUpError;
 
        // Supabase answers with an empty identities array when the address already has an account.
        if (signUpData.user && signUpData.user.identities?.length === 0) {
          setMessage('This email may already have an account. Try signing in, or use "Forgot password?" to set a new one.');
          setTab('login');
          // Clear the referral code as the user already exists.
          localStorage.removeItem('referral_code');
        } else {
          setMessage("Confirmation email sent! Please check your inbox.");
          setSentTo(email);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    }

    setLoading(false);
  };

  const handleResend = async () => {
    if (!sentTo) return;
    setResendNote(null);
    setLoading(true);
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: `${getBaseUrl()}/auth/callback` },
    });
    setResendNote(resendError ? resendError.message : 'Email sent again. It can take a minute to arrive.');
    setLoading(false);
  };

  const handleForgotPassword = async () => {
    setError(null);
    setMessage(null);
    if (!email) {
      setError('Enter your email address above, then choose "Forgot password?" again.');
      return;
    }
    setLoading(true);
    rememberNextPath('/auth/reset-password');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getBaseUrl()}/auth/callback`,
    });
    // The same answer either way, so this form does not reveal who has an account.
    if (resetError && resetError.status === 429) setError('Too many attempts. Please wait a few minutes and try again.');
    else setMessage('If this email has an account, a link to set a new password is on its way. Open it in this browser.');
    if (resetError) console.error('Password reset request failed:', resetError.message);
    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setMessage(null);
    setLoading(true);
    rememberNextPath(hasNext ? nextPath : null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${getBaseUrl()}/auth/callback`,
        // Let people with several Google accounts choose which one to use.
        queryParams: { prompt: 'select_account' },
      },
    });

    // On success the browser leaves for Google, so only a failure needs handling here.
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  };

  const handleLinkedInSignIn = async () => {
    setError(null);
    rememberNextPath(hasNext ? nextPath : null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'linkedin_oidc',
      options: {
        scopes: 'openid profile email w_member_social',
        redirectTo: `${getBaseUrl()}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
    }
  };

  return (
    <main lang={lang} dir={dir} className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-12">
      <Head><title>{`${tab === 'login' ? t('Sign in') : t('Create your profile')} · Trustedin`}</title></Head>
      <Logo />
      <div className="mt-8 w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-semibold tracking-[-0.48px] rtl:tracking-normal">{tab === 'login' ? t('Sign in') : t('Create your profile')}</h1>
        <Card>
          <CardContent className="pt-4 sm:pt-5">
            <Tabs value={tab} onValueChange={(value) => {
              setTab(value as 'login' | 'signup');
              setError(null);
              setMessage(null);
            }} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">{t('Sign in')}</TabsTrigger>
                <TabsTrigger value="signup">{t('Create account')}</TabsTrigger>
              </TabsList>
            </Tabs>

            {sentTo ? (
              <Enter className="mt-6 space-y-3 text-center" role="status" aria-live="polite">
                <h2 className="text-base font-semibold">{t('Check your inbox')}</h2>
                <p className="text-sm">
                  {rich(t('We sent a confirmation link to {email}. Open it to activate your account.'), { email: <strong><bdi>{sentTo}</bdi></strong> })}
                </p>
                <p className="text-[13px] text-muted-foreground">{t('It can take a minute. If it is not there, check your spam folder.')}</p>
                {resendNote && <p className="text-[13px]">{t(resendNote)}</p>}
                <div className="flex flex-col gap-2 pt-1">
                  <Button type="button" variant="outline" onClick={handleResend} disabled={loading}>{t('Resend the email')}</Button>
                  <Button type="button" variant="ghost" onClick={() => { setSentTo(null); setResendNote(null); setMessage(null); }}>{t('Use a different email')}</Button>
                </div>
              </Enter>
            ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Email */}
              <div className="grid gap-2">
                <Label htmlFor="email">{t('Email address')}</Label>
                <Input
                  id="email"
                  autoComplete="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>

              {/* Password */}
              <div className="grid gap-2 relative">
                <Label htmlFor="password">{t('Password')}</Label>
                <div className="relative">
                  <Input
                    className="pe-10"
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute inset-y-0 end-0 grid w-10 place-items-center text-muted-foreground"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {tab === 'login' && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={loading}
                    className="justify-self-end text-sm text-link hover:underline"
                  >
                    {t('Forgot password?')}
                  </button>
                )}
              </div>

              {/* Repeat password (Signup only) */}
              <Fold open={tab === 'signup'}>
                <div className="grid gap-2 relative">
                  <Label htmlFor="confirmPassword">{t('Repeat password')}</Label>
                  <div className="relative">
                    <Input
                      className="pe-10"
                      autoComplete="new-password"
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? t('Hide password') : t('Show password')}
                      onClick={() => setShowConfirmPassword(prev => !prev)}
                      className="absolute inset-y-0 end-0 grid w-10 place-items-center text-muted-foreground"
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </Fold>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <ReloadIcon className="me-2 h-4 w-4 animate-spin" /> :
                  (tab === 'login' ? t('Sign in') : t('Create account'))}
              </Button>

              {/* Divider */}
              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-card px-2 text-muted-foreground">
                    {t('or')}
                  </span>
                </div>
              </div>

              {/* Google Login / Signup (one flow: Google creates the account on first use) */}
              <Button variant="outline" className="w-full" onClick={handleGoogleSignIn} type="button" disabled={loading}>
                <GoogleLogo /> {t('Continue with {name}', { name: 'Google' })}
              </Button>

              {/* LinkedIn Login */}
              <Button variant="outline" className="w-full" onClick={handleLinkedInSignIn} type="button">
                <Linkedin className="me-2 h-4 w-4" /> {t('Continue with {name}', { name: 'LinkedIn' })}
              </Button>

              {tab === 'signup' && (
                <p className="text-center text-xs text-muted-foreground">
                  {rich(t('By creating an account you agree to the {terms} and the {privacy}.'), {
                    terms: <Link href="/terms" className="underline">{t('Terms of use')}</Link>, privacy: <Link href="/privacy" className="underline">{t('Privacy policy')}</Link>,
                  })}
                </p>
              )}
              {error && <div role="alert"><Enter key={error} className="text-center text-sm text-destructive">{t(error)}</Enter></div>}
              {message && <p role="status" className="text-center text-sm text-success">{t(message)}</p>}
            </form>
            )}
          </CardContent>
        </Card>
        <VisitorLanguage className="mx-auto mt-6 block" />
      </div>
    </main>
  );
}
