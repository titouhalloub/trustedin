import Logo from '@/components/Logo';
import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useSessionContext, useSupabaseClient } from '@supabase/auth-helpers-react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** The link in the reset email signs the person in through /auth/callback, then lands here. */
export default function ResetPasswordPage() {
  const { isLoading, session } = useSessionContext();
  const supabase = useSupabaseClient();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (!updateError) {
      // Whoever knew the old password may still be signed in elsewhere.
      await supabase.auth.signOut({ scope: 'others' });
      setDone(true);
    } else {
      setError(updateError.message);
    }
    setSaving(false);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background p-4">
      <Logo />
      <Head><title>Set a new password · Trustedin</title></Head>
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle>Set a new password</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin" aria-label="Loading" />
          ) : done ? (
            <div className="space-y-4">
              <p role="status">Your password is changed. Other devices have been signed out.</p>
              <Button className="w-full" onClick={() => router.push('/feed')}>Continue</Button>
            </div>
          ) : !session ? (
            <div className="space-y-4">
              <p>This link has expired or was opened in a different browser. Ask for a new one from the sign-in page.</p>
              <Button asChild className="w-full"><Link href="/auth">Back to sign in</Link></Button>
            </div>
          ) : (
            <form onSubmit={save} className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="new-password">New password</Label>
                <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="confirm-password">Repeat the new password</Label>
                <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={saving}>
                {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}Save password
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
