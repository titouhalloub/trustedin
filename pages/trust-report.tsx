import { useEffect, useMemo, useState } from 'react';
import { useSessionContext, useUser } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useLang } from '@/lib/useLang';
import { trustT } from '@/lib/pageI18n';
import type { Lang } from '@/lib/shareI18n';
import { ShieldCheck, Github, BriefcaseBusiness, GraduationCap, BadgeCheck, Clock3, FileText } from 'lucide-react';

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
  scoreExplanation: { storedScore: number | null; scoreFromCurrentInputs: number; maxScore: number; formula: string; isStale: boolean };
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
  const style = value === 'approved' || value === 'verified'
    ? 'bg-emerald-100 text-emerald-800'
    : value === 'pending' || value === 'in_review' || value === 'in review'
      ? 'bg-amber-100 text-amber-800'
      : value === 'declined' || value === 'rejected'
        ? 'bg-rose-100 text-rose-800'
        : 'bg-slate-100 text-slate-700';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>{labelStatus(status, trustT(lang))}</span>;
}

function dateLabel(value: string | null | undefined, na: string, lang: Lang) {
  if (!value) return na;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? na : date.toLocaleDateString(lang);
}

export default function TrustReport() {
  const user = useUser();
  const [lang, setLang] = useLang();
  const L = trustT(lang);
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
  if (error || !data) return <main className="min-h-screen p-8 flex items-center justify-center"><Card className="max-w-lg w-full"><CardHeader><CardTitle>{L.unavailable}</CardTitle></CardHeader><CardContent>{error || L.noData}</CardContent></Card></main>;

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
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">{L.kicker}</p>
          <div className="flex gap-2 text-sm"><button type="button" className={lang === 'en' ? 'font-semibold underline' : 'text-slate-500'} onClick={() => setLang('en')}>EN</button><button type="button" className={lang === 'fr' ? 'font-semibold underline' : 'text-slate-500'} onClick={() => setLang('fr')}>FR</button></div>
          <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">{profile.full_name || profile.username || L.yourDossier}</h1>
          {profile.headline && <p className="text-lg text-slate-600">{profile.headline}</p>}
          {profile.bio && <p className="max-w-3xl text-slate-600">{profile.bio}</p>}
          <p className="text-sm text-slate-500">{L.transparent}</p>
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader className="flex flex-row items-center gap-3">
              <ShieldCheck className="h-7 w-7 text-primary" />
              <div><CardTitle>{L.storedScore}</CardTitle><p className="text-sm text-slate-500">{L.scale}</p></div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-end gap-2"><span className="text-5xl font-bold text-primary">{data.scoreExplanation.storedScore ?? '—'}</span><span className="pb-1 text-slate-500">/ {data.scoreExplanation.maxScore}</span></div>
              <Progress value={score / 10} className="h-3" />
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{profile.badge_level || L.noBadge}</span>{data.scoreExplanation.isStale && <StatusPill status="pending" />}</div>
              <p className="text-sm text-slate-600">{data.scoreExplanation.isStale ? L.stale(data.scoreExplanation.scoreFromCurrentInputs) : L.implies(data.scoreExplanation.scoreFromCurrentInputs)}</p>
              <details className="text-sm text-slate-600"><summary className="cursor-pointer font-medium">{L.howCalc}</summary><p className="mt-2">{L.formulaNote(data.scoreExplanation.formula)}</p></details>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{L.identity}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <StatusPill status={confirmedSubmissions.length ? 'approved' : latestSubmission?.status} />
              <p className="text-sm text-slate-600">{confirmedDidit ? L.diditOk : confirmedSubmissions.length ? L.someOk : L.noIdentity}</p>
              {latestSubmission && <p className="text-xs text-slate-500">{L.latest} {latestSubmission.verification_type} · {dl(latestSubmission.created_at)}</p>}
              {profile.verification_level === 'verified' && !confirmedSubmissions.length && <p className="text-xs text-amber-700">{L.legacy}</p>}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><Github className="h-5 w-5" /><CardTitle>{L.connected}</CardTitle></CardHeader>
            <CardContent>
              {data.github ? <div className="space-y-2">
                <div className="flex items-center justify-between gap-2"><a className="font-semibold text-primary underline" href={`https://github.com/${encodeURIComponent(data.github.username)}`} target="_blank" rel="noreferrer">@{data.github.username}</a><StatusPill status="approved" /></div>
                <div className="grid grid-cols-2 gap-3 text-sm"><div><p className="text-slate-500">{L.followers}</p><p className="text-xl font-semibold">{data.github.followers ?? 0}</p></div><div><p className="text-slate-500">{L.repos}</p><p className="text-xl font-semibold">{data.github.public_repos ?? 0}</p></div></div>
                <p className="text-xs text-slate-500">{L.synced} {dl(data.github.synced_at)}. {L.providerNote}</p>
              </div> : <p className="text-sm text-slate-600">{L.noGithub}</p>}
              <div className="mt-3 border-t pt-3 text-sm text-slate-600">{L.linkedin}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><BadgeCheck className="h-5 w-5" /><CardTitle>{L.history}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.verificationSubmissions.length ? data.verificationSubmissions.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0">
                <div><p className="font-medium">{item.verification_type || L.submissionDefault}</p><p className="text-xs text-slate-500">{L.submitted} {dl(item.created_at)}{item.reviewed_at ? ` · ${L.reviewed} ${dl(item.reviewed_at)}` : ''}</p></div><StatusPill status={item.status} />
              </div>) : <p className="text-sm text-slate-600">{L.noSubmissions}</p>}
              {data.professionalVerifications.length > 0 && <div className="pt-2"><p className="mb-2 text-sm font-semibold">{L.profRequests}</p>{data.professionalVerifications.map((item) => <div key={item.id} className="flex justify-between gap-3 py-1 text-sm"><span>{item.candidate_id === user.id ? L.received : L.sent} · {dl(item.created_at)}</span><StatusPill status={item.status} /></div>)}</div>}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><BriefcaseBusiness className="h-5 w-5" /><CardTitle>{L.experience}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {data.experiences.length ? data.experiences.map((item) => <article key={item.id} className="border-b pb-4 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{item.title}</h3><p className="text-sm text-slate-600">{item.company}</p></div><StatusPill status={itemVerificationStatus(item.id)} /></div>
                <p className="mt-1 text-xs text-slate-500">{dl(item.start_date)} – {item.is_current ? L.present : dl(item.end_date)}</p>
                {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.description}</p>}
              </article>) : <p className="text-sm text-slate-600">{L.noExperience}</p>}
              <p className="text-xs text-slate-500">{L.selfNote}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><GraduationCap className="h-5 w-5" /><CardTitle>{L.education}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {data.education.length ? data.education.map((item) => <article key={item.id} className="border-b pb-4 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{item.degree}</h3><p className="text-sm text-slate-600">{item.school}</p>{item.field_of_study && <p className="text-sm text-slate-500">{item.field_of_study}</p>}</div><StatusPill status={itemVerificationStatus(item.id)} /></div>
                <p className="mt-1 text-xs text-slate-500">{dl(item.start_date)} – {dl(item.end_date)}</p>
              </article>) : <p className="text-sm text-slate-600">{L.noEducation}</p>}
              <p className="text-xs text-slate-500">{L.selfNote}</p>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><FileText className="h-5 w-5" /><CardTitle>{L.skills}</CardTitle></CardHeader>
            <CardContent>
              {data.skills.length ? <div className="flex flex-wrap gap-2">{data.skills.map((skill) => <span key={skill.id} className="rounded-full border bg-white px-3 py-1 text-sm">{skill.name} <span className="text-xs text-slate-400">· {L.selfReported}</span></span>)}</div> : <p className="text-sm text-slate-600">{L.noSkills}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center gap-3"><Clock3 className="h-5 w-5" /><CardTitle>{L.scoreHistory}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.scoreHistory.length ? data.scoreHistory.map((item, index) => <div key={`${item.created_at}-${index}`} className="flex items-start justify-between gap-3 border-b pb-2 last:border-0">
                <div><p className="text-sm font-medium">{item.reason || L.scoreUpdate}</p><p className="text-xs text-slate-500">{dl(item.created_at)}</p></div>
                <div className="text-right"><p className={`font-semibold ${item.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{item.delta > 0 ? '+' : ''}{item.delta}</p><p className="text-xs text-slate-500">{L.newScore} {item.new_score}</p></div>
              </div>) : <p className="text-sm text-slate-600">{L.noHistory}</p>}
            </CardContent>
          </Card>
        </section>

        <footer className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          <strong>{L.standardLabel}</strong> {L.standard}
        </footer>
      </div>
    </main>
  );
}
