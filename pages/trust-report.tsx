import { Count } from '@/components/motion';
import { useEffect, useMemo, useState } from 'react';
import { useSessionContext, useUser } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrustBreakdownCard } from '@/components/TrustBreakdownCard';
import { Progress } from '@/components/ui/progress';
import { useLang } from '@/lib/useLang';
import { useT } from '@/components/platform/kit';
import { trustT } from '@/lib/pageI18n';
import { SHARE_LANGS, type Lang } from '@/lib/shareI18n';
import Head from 'next/head';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type EvidenceStatus = 'approved' | 'pending' | 'declined' | 'rejected' | 'unknown';

interface DossierData {
  profile: {
    id: string;
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
    bio: string | null;
    headline: string | null;
    trust_score: number | null;
    badge_level: string | null;
    verification_level: string | null;
    created_at: string | null;
    followers_count: number | null;
    following_count: number | null;
    github_username: string | null;
  };
  github: { username: string; followers: number | null; public_repos: number | null; synced_at: string | null } | null;
  experiences: Array<{ id: string; title: string; company: string; start_date: string; end_date: string | null; is_current: boolean | null; description: string | null }>;
  education: Array<{ id: string; school: string; degree: string; field_of_study: string | null; start_date: string; end_date: string | null }>;
  skills: Array<{ id: string; name: string; created_at: string | null }>;
  verificationSubmissions: Array<{ id: string; verification_type: string; status: string; created_at: string; reviewed_at: string | null }>;
  professionalVerifications: Array<{ id: string; verifier_id: string; candidate_id: string; related_entity_id: string | null; status: string; created_at: string }>;
  scoreHistory: Array<{ delta: number; reason: string; created_at: string; new_score: number }>;
  scoreExplanation: { storedScore: number | null; maxScore: number; capped: boolean; computedAt: string | null };
}

function labelStatus(status: string | null | undefined, L: ReturnType<typeof trustT>) {
  const value = (status || 'unknown').toLowerCase();
  if (value === 'approved' || value === 'verified') return L.confirmed;
  if (value === 'pending' || value === 'in_review' || value === 'in review') return L.pending;
  if (value === 'declined' || value === 'rejected') return L.notApproved;
  if (value === 'self-reported') return L.selfReported;
  return L.notVerified;
}

function StatusPill({ status }: { status?: string | null }) {
  const [lang] = useLang();
  const value = (status || '').toLowerCase();
  const variant = value === 'approved' || value === 'verified' ? 'success'
    : value === 'pending' || value === 'in_review' || value === 'in review' ? 'warning'
      : value === 'declined' || value === 'rejected' ? 'destructive' : 'secondary';
  return <Badge variant={variant} className="shrink-0">{labelStatus(status, trustT(lang))}</Badge>;
}

function dateLabel(value: string | null | undefined, na: string, lang: Lang) {
  if (!value) return na;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? na : date.toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : lang);
}

export default function TrustReport() {
  const user = useUser();
  const [lang, setLang] = useLang();
  const L = trustT(lang); const { t, label } = useT();
  const dl = (v?: string | null) => dateLabel(v, L.dateNA, lang);
  const { isLoading: sessionLoading } = useSessionContext();
  const [data, setData] = useState<DossierData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Do not treat a temporarily unresolved user as signed out.
    if (sessionLoading) {
      setLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      setData(null);
      setError(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    // Clear the previous user's dossier and any prior error before fetching.
    setLoading(true);
    setData(null);
    setError(null);

    (async () => {
      try {
        const response = await fetch(`/api/trust-report/${encodeURIComponent(user.id)}`);
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || L.loadFail);
        if (!cancelled) setData(payload as DossierData);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : L.loadFail);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, sessionLoading]);

  const latestSubmission = data?.verificationSubmissions[0];
  const confirmedSubmissions = useMemo(
    () => data?.verificationSubmissions.filter((item) => item.status?.toLowerCase() === 'approved') ?? [],
    [data?.verificationSubmissions]
  );

  if (loading) return <main className="min-h-screen p-8 flex items-center justify-center"><p>{L.loading}</p></main>;
  if (!user) return <main className="min-h-screen p-8 flex items-center justify-center"><Card className="max-w-lg w-full"><CardHeader><CardTitle>{L.signInTitle}</CardTitle></CardHeader></Card></main>;
  if (error || !data) return <main className="min-h-screen p-8 flex items-center justify-center"><Card className="max-w-lg w-full"><CardHeader><CardTitle>{L.unavailable}</CardTitle></CardHeader><CardContent>{t(error) || L.noData}</CardContent></Card></main>;

  const profile = data.profile;
  const score = Math.max(0, Math.min(1000, Number(data.scoreExplanation.storedScore ?? 0)));
  const confirmedDidit = confirmedSubmissions.some((item) => item.verification_type?.toLowerCase().includes('didit'));

  const itemVerificationStatus = (entityId: string) => {
    const related = data.professionalVerifications.filter((item) => item.related_entity_id === entityId);
    if (related.some((item) => item.status?.toLowerCase() === 'approved')) return 'approved';
    if (related.some((item) => item.status?.toLowerCase() === 'pending')) return 'pending';
    return 'self-reported';
  };

  return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="page">
      <Head><title>{t('{title} · Trustedin', { title: L.kicker })}</title></Head>
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="page-title">{L.kicker}</h1>
            <p className="mt-1 text-sm">{[profile.full_name || profile.username || L.yourDossier, profile.headline].filter(Boolean).join(' · ')}</p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{L.transparent}</p>
          </div>
          <div role="group" aria-label={t('Language')} className="flex gap-1">
            {SHARE_LANGS.map(([code, name]) => <Button key={code} size="sm" variant={lang === code ? 'secondary' : 'ghost'} aria-pressed={lang === code} onClick={() => setLang(code)}>{name}</Button>)}
          </div>
        </header>

        <section className="grid gap-6 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader>
              <div><CardTitle>{L.storedScore}</CardTitle><p className="text-sm text-muted-foreground">{L.scale}</p></div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-end gap-2"><span className="text-5xl font-semibold tabular-nums tracking-[-0.03em]">{data.scoreExplanation.storedScore == null ? '—' : <Count value={Number(data.scoreExplanation.storedScore)} />}</span><span className="pb-1 text-muted-foreground">/ {data.scoreExplanation.maxScore}</span></div>
              <Progress value={score / 10}  />
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{profile.badge_level ? t(profile.badge_level) : L.noBadge}</span></div>
              {data.scoreExplanation.capped && <p className="text-sm text-muted-foreground">{L.capped}</p>}
              {data.scoreExplanation.computedAt && <p className="text-sm text-muted-foreground">{L.calculatedOn} {dl(data.scoreExplanation.computedAt)}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{L.identity}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <StatusPill status={confirmedSubmissions.length ? 'approved' : latestSubmission?.status} />
              <p className="text-sm text-muted-foreground">{confirmedDidit ? L.diditOk : confirmedSubmissions.length ? L.someOk : L.noIdentity}</p>
              {latestSubmission && <p className="text-xs text-muted-foreground">{L.latest} {latestSubmission.verification_type} · {dl(latestSubmission.created_at)}</p>}
              {profile.verification_level === 'verified' && !confirmedSubmissions.length && <p className="text-xs text-amber-700">{L.legacy}</p>}
            </CardContent>
          </Card>
        </section>

        <TrustBreakdownCard userId={profile.id} />

        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>{L.connected}</CardTitle></CardHeader>
            <CardContent>
              {data.github ? <div className="space-y-2">
                <div className="flex items-center justify-between gap-2"><a className="text-sm font-medium text-link hover:underline" href={`https://github.com/${encodeURIComponent(data.github.username)}`} target="_blank" rel="noreferrer">@{data.github.username}</a><StatusPill status="approved" /></div>
                <div className="grid grid-cols-2 gap-3 text-sm"><div><p className="text-muted-foreground">{L.followers}</p><p className="text-xl font-semibold">{data.github.followers ?? 0}</p></div><div><p className="text-muted-foreground">{L.repos}</p><p className="text-xl font-semibold">{data.github.public_repos ?? 0}</p></div></div>
                <p className="text-xs text-muted-foreground">{L.synced} {dl(data.github.synced_at)}. {L.providerNote}</p>
              </div> : <p className="text-sm text-muted-foreground">{L.noGithub}</p>}
              <div className="mt-3 border-t pt-3 text-sm text-muted-foreground">{L.linkedin}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{L.history}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.verificationSubmissions.length ? data.verificationSubmissions.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0">
                <div><p className="font-medium">{item.verification_type || L.submissionDefault}</p><p className="text-xs text-muted-foreground">{L.submitted} {dl(item.created_at)}{item.reviewed_at ? ` · ${L.reviewed} ${dl(item.reviewed_at)}` : ''}</p></div><StatusPill status={item.status} />
              </div>) : <p className="text-sm text-muted-foreground">{L.noSubmissions}</p>}
              {data.professionalVerifications.length > 0 && <div className="pt-2"><p className="mb-2 text-sm font-semibold">{L.profRequests}</p>{data.professionalVerifications.map((item) => <div key={item.id} className="flex justify-between gap-3 py-1 text-sm"><span>{item.candidate_id === user.id ? L.received : L.sent} · {dl(item.created_at)}</span><StatusPill status={item.status} /></div>)}</div>}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>{L.experience}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {data.experiences.length ? data.experiences.map((item) => <article key={item.id} className="border-b pb-4 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-medium">{item.title}</h3><p className="text-sm text-muted-foreground">{item.company}</p></div><StatusPill status={itemVerificationStatus(item.id)} /></div>
                <p className="mt-1 text-xs text-muted-foreground">{dl(item.start_date)} – {item.is_current ? L.present : dl(item.end_date)}</p>
                {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>}
              </article>) : <p className="text-sm text-muted-foreground">{L.noExperience}</p>}
              <p className="text-xs text-muted-foreground">{L.selfNote}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{L.education}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {data.education.length ? data.education.map((item) => <article key={item.id} className="border-b pb-4 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-medium">{item.degree}</h3><p className="text-sm text-muted-foreground">{item.school}</p>{item.field_of_study && <p className="text-sm text-muted-foreground">{item.field_of_study}</p>}</div><StatusPill status={itemVerificationStatus(item.id)} /></div>
                <p className="mt-1 text-xs text-muted-foreground">{dl(item.start_date)} – {dl(item.end_date)}</p>
              </article>) : <p className="text-sm text-muted-foreground">{L.noEducation}</p>}
              <p className="text-xs text-muted-foreground">{L.selfNote}</p>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>{L.skills}</CardTitle></CardHeader>
            <CardContent>
              {data.skills.length ? <div className="flex flex-wrap gap-2">{data.skills.map((skill) => <span key={skill.id} className="rounded-full border bg-card px-3 py-1 text-sm">{skill.name} <span className="text-xs text-muted-foreground">· {L.selfReported}</span></span>)}</div> : <p className="text-sm text-muted-foreground">{L.noSkills}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{L.scoreHistory}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.scoreHistory.length ? data.scoreHistory.map((item, index) => <div key={`${item.created_at}-${index}`} className="flex items-start justify-between gap-3 border-b pb-2 last:border-0">
                <div><p className="text-sm font-medium">{item.reason ? label(item.reason) : L.scoreUpdate}</p><p className="text-xs text-muted-foreground">{dl(item.created_at)}</p></div>
                <div className="text-end"><p className={`font-semibold ${item.delta >= 0 ? 'text-success' : 'text-destructive'}`}>{item.delta > 0 ? '+' : ''}{item.delta}</p><p className="text-xs text-muted-foreground">{L.newScore} {item.new_score}</p></div>
              </div>) : <p className="text-sm text-muted-foreground">{L.noHistory}</p>}
            </CardContent>
          </Card>
        </section>

        <footer className="border-t pt-4 text-sm text-muted-foreground">
          <strong>{L.standardLabel}</strong> {L.standard}
        </footer>
      </div>
    </main>
  );
}
