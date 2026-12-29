import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import { useVisitorT } from '@/components/platform/visitor';

export interface ProgressStep { id: string; label: string; status: 'running' | 'done' | 'failed'; detail?: string }

// Vertical step tree: one icon per step, joined by a line, newest at the bottom.
export default function AssistantProgress({ steps }: { steps: ProgressStep[] }) {
  const { t } = useVisitorT();
  if (!steps.length) return null;
  return (
    <ol className="space-y-0" aria-live="polite">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={s.id} className="relative flex gap-3 pb-4 last:pb-0">
            {!last && <span className="absolute start-[9px] top-5 h-full w-px bg-border" aria-hidden />}
            <span className="relative z-10 mt-0.5 bg-background">
              {s.status === 'running' && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
              {s.status === 'done' && <CheckCircle2 className="h-5 w-5 text-success" />}
              {s.status === 'failed' && <XCircle className="h-5 w-5 text-destructive" />}
            </span>
            <div className="min-w-0">
              <p className={`text-sm font-medium ${s.status === 'failed' ? 'text-destructive' : ''}`}>{t(s.label)}</p>
              {s.detail && <p className={`break-words text-xs ${s.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}>{t(s.detail)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
