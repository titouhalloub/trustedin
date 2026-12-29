import { useState } from 'react';
import { useVisitorT } from '@/components/platform/visitor';

/** Short notes beside the headline. Each opens on hover, tap or keyboard; one stays open at a time. */
export function HeroPoints({ points }: { points: { title: string; text: string }[] }) {
  const { t } = useVisitorT();
  const [open, setOpen] = useState<number | null>(null);
  const [folded, setFolded] = useState<number | null>(null);
  return (
    <div className="home-points">
      {points.map((point, index) => (
        <button
          key={point.title}
          type="button"
          className="home-point"
          aria-expanded={open === index}
          data-folded={folded === index ? '' : undefined}
          onClick={() => { setFolded(open === index ? index : null); setOpen(open === index ? null : index); }}
          onPointerLeave={() => setFolded(null)}
        >
          <strong>{t(point.title)}</strong> <span>{t(point.text)}</span>
        </button>
      ))}
    </div>
  );
}
