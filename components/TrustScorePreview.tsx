import { BadgeCheck } from 'lucide-react';

// Sample data for the landing page, clearly labelled as an example. The parts are those of the real score.
const SAMPLE = {
  score: 742,
  parts: [
    { label: 'Identity', value: 90 },
    { label: 'Network', value: 72 },
    { label: 'Open source', value: 58 },
    { label: 'Profile completeness', value: 85 },
  ],
};

/** An example Trust Score and what it is made of. */
export function TrustScorePreview({ className = '' }: { className?: string }) {
  return (
    <figure className={`rounded-xl bg-card p-6 text-card-foreground shadow-menu ${className}`}>
      <figcaption className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">Trust Score</span><span className="text-muted-foreground">Example</span></figcaption>
      <p className="mt-4 flex items-baseline gap-2"><span className="text-6xl font-semibold tabular-nums tracking-[-0.05em]">{SAMPLE.score}</span><span className="text-muted-foreground">of 1,000</span></p>
      <p className="mt-3 flex items-center gap-1.5 text-sm"><BadgeCheck aria-hidden className="h-4 w-4 text-blue-500" />Identity confirmed</p>
      <ul className="mt-6 space-y-4 border-t pt-5">
        {SAMPLE.parts.map((part) => (
          <li key={part.label}>
            <div className="mb-1.5 flex justify-between text-sm"><span>{part.label}</span><span className="tabular-nums text-muted-foreground">{part.value}%</span></div>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground" style={{ width: `${part.value}%` }} /></div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default TrustScorePreview;
