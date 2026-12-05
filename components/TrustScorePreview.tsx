import { ShieldCheck } from 'lucide-react';

interface TrustScorePreviewProps {
  className?: string;
}

// Sample data for the landing page. Clearly labelled "Example" in the UI.
const SAMPLE = {
  score: 82,
  sources: [
    { label: 'GitHub contributions', value: 88 },
    { label: 'LinkedIn achievements', value: 79 },
    { label: 'Network authenticity', value: 76 },
  ],
};

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Score ring plus the three sources behind it. Always brand blue: a low score is information, not a warning. */
export function TrustScorePreview({ className = '' }: TrustScorePreviewProps) {
  const filled = (SAMPLE.score / 100) * CIRCUMFERENCE;
  return (
    <div className={`rounded-2xl border bg-card p-5 text-card-foreground shadow-card ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="font-semibold">Example Trust Report</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Identity verified
        </span>
      </div>
      <div className="grid items-center gap-5 sm:grid-cols-[120px_minmax(0,1fr)]">
        <div className="relative h-[120px] w-[120px]" role="img" aria-label={`Trust score ${SAMPLE.score} out of 100`}>
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="12" className="stroke-muted" />
            <circle
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
              className="stroke-primary"
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center leading-none">
            <div>
              <span className="text-4xl font-extrabold tabular-nums tracking-tight">{SAMPLE.score}</span>
              <span className="mt-1 block text-[11px] uppercase tracking-wider text-muted-foreground">of 100</span>
            </div>
          </div>
        </div>
        <ul className="grid gap-3">
          {SAMPLE.sources.map((s) => (
            <li key={s.label}>
              <div className="mb-1 flex justify-between text-sm">
                <span>{s.label}</span>
                <span className="font-semibold tabular-nums">{s.value}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${s.value}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Example data for illustration.</p>
    </div>
  );
}

export default TrustScorePreview;
