import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig } from 'motion/react';
import * as m from 'motion/react-m';

/*
 * Every animation of the site is built from the pieces in this file.
 * A page is sent complete and visible. Things only start hidden once the animation code is there,
 * so nothing stays hidden when that code is slow, blocked or missing.
 */
type Engine = typeof import('./features');
let engine: Engine | null = null;
const waiting = new Set<() => void>();
const loadFeatures = () => import('./features').then((loaded) => {
  engine = loaded;
  setTimeout(() => waiting.forEach((tell) => tell()));
  return loaded.domAnimation;
});
const subscribe = (tell: () => void) => { waiting.add(tell); return () => { waiting.delete(tell); }; };
const useReady = () => useSyncExternalStore(subscribe, () => engine !== null, () => false);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE = [0.22, 1, 0.36, 1] as const;
const wait = (index: number, step = 0.035) => Math.min(index, 8) * step;

/** Put once around the app. People who asked their device for less motion get no movement, only short fades. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadFeatures} strict><MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: EASE }}>{children}</MotionConfig></LazyMotion>;
}

type EnterProps = ComponentProps<typeof m.div> & { as?: 'div' | 'section' | 'span' | 'li'; index?: number; distance?: number };
/** Fades and rises into place when it is added to the page. */
export function Enter({ as = 'div', index = 0, distance = 8, ...props }: EnterProps) {
  const Tag = m[as] as typeof m.div;
  return <Tag initial={engine ? { opacity: 0, y: distance } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: wait(index) }} {...props} />;
}

/** Like Enter, for long pages: waits until the reader scrolls to it. */
export function Reveal({ as = 'div', index = 0, distance = 20, ...props }: EnterProps) {
  const Tag = m[as] as typeof m.div;
  const ref = useRef<HTMLDivElement>(null);
  const ready = useReady();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!ready || !node || node.getBoundingClientRect().top < window.innerHeight) return;
    setHidden(true);
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setHidden(false); watch.disconnect(); } });
    watch.observe(node);
    return () => watch.disconnect();
  }, [ready]);
  return <Tag ref={ref} data-reveal="" initial={false} animate={hidden ? { opacity: 0, y: distance } : { opacity: 1, y: 0 }} transition={hidden ? { duration: 0 } : { duration: 0.6, ease: EASE, delay: wait(index, 0.08) }} {...props} />;
}

const FOLDED = { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: 'hidden' };
/** A list whose rows appear one after another, and fold away when they are removed. */
export function Rows({ children, ...props }: ComponentProps<'ul'>) {
  return (
    <ul {...props}>
      <AnimatePresence>
        {Children.map(children, (row, index) => (isValidElement(row) && row.type === 'li'
          ? <m.li {...(row.props as ComponentProps<typeof m.li>)} initial={engine ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0, transition: { delay: wait(index) } }} exit={FOLDED} />
          : row))}
      </AnimatePresence>
    </ul>
  );
}

/** Cards that can be added to or removed from a list. Each child needs a key. */
export function Stack({ children }: { children: ReactNode }) {
  return (
    <AnimatePresence>
      {Children.map(children, (item, index) => (isValidElement(item)
        ? <m.div initial={engine ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0, transition: { delay: wait(index) } }} exit={FOLDED}>{item}</m.div>
        : item))}
    </AnimatePresence>
  );
}

/** Opens and closes a part of the page. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && <m.div initial={engine ? { opacity: 0, height: 0, overflow: 'hidden' } : false} animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }} exit={{ opacity: 0, height: 0, overflow: 'hidden' }}>{children}</m.div>}
    </AnimatePresence>
  );
}

/** The filled part of a bar. It grows from the start side, also in right-to-left languages. */
export function Fill({ percent, index = 0, ...props }: Omit<ComponentProps<typeof m.span>, 'initial' | 'animate'> & { percent: number; index?: number }) {
  return <m.span {...props} initial={engine ? { width: '0%' } : false} animate={{ width: `${percent}%` }} transition={{ duration: 0.6, ease: EASE, delay: 0.1 + wait(index, 0.07) }} />;
}

/** A number that counts up to its value. */
export function Count({ value, format = String }: { value: number; format?: (value: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const write = useRef(format);
  write.current = format;
  useLayoutEffect(() => {
    const node = ref.current; const start = from.current;
    from.current = value;
    if (!engine || !node || start === value || calm()) return;
    const run = engine.animate(start, value, { duration: 0.9, ease: EASE, onUpdate: (now) => { node.textContent = write.current(Math.round(now)); } });
    node.textContent = write.current(start);
    return () => { run.stop(); node.textContent = write.current(value); };
  }, [value]);
  return <span ref={ref}>{format(value)}</span>;
}

/** Gives a short pop each time `on` becomes true, for example on a like. */
export function Pop({ on, children }: { on: boolean; children: ReactNode }) {
  const first = useRef(true);
  useEffect(() => { first.current = false; }, []);
  return <m.span className="inline-flex" initial={false} animate={on && !first.current ? { scale: [1, 1.35, 1] } : { scale: 1 }}>{children}</m.span>;
}

const places = new Map<string, Box>();
type Box = { x: number; y: number; width: number; height: number };
/**
 * The mark under a tab or behind a menu entry. It slides to the entry that matches `active`.
 * Goes inside the list, which needs the classes "relative isolate" and "group/marked".
 * `name` keeps the last place when the list is built again on the next page.
 */
export function ActiveMark({ active, name, line, className }: { active: string; name?: string; line?: boolean; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const ready = useReady();
  const [box, setBox] = useState<Box | null>(null);
  const start = useRef(name ? places.get(name) : undefined);
  useEffect(() => {
    const zero = ref.current; const list = zero?.closest<HTMLElement>('[class*="group/marked"]');
    if (!ready || !zero || !list) return;
    const measure = () => {
      const node = list.querySelector<HTMLElement>(active);
      // Measured from a point in the corner of the list, which is right in both reading directions and with any scrollbar.
      const from = zero.getBoundingClientRect(); const at = node?.getBoundingClientRect();
      const next = node && at?.width ? { x: Math.round(at.left - from.left), y: Math.round(at.top - from.top), width: node.offsetWidth, height: node.offsetHeight } : null;
      if (next && name) places.set(name, next);
      list.toggleAttribute('data-marked', !!next);
      setBox((old) => (old && next && old.x === next.x && old.y === next.y && old.width === next.width && old.height === next.height ? old : next));
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(list);
    const changes = new MutationObserver(measure);
    changes.observe(list, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-state', 'aria-current'] });
    return () => { sizes.disconnect(); changes.disconnect(); list.removeAttribute('data-marked'); };
  }, [ready, active, name]);
  const place = (b: Box) => (line ? { x: b.x, width: b.width } : b);
  return (
    <>
      <span ref={ref} aria-hidden style={{ margin: 0 }} className="pointer-events-none absolute left-0 top-0 h-0 w-0" />
      {box && <m.span aria-hidden style={{ margin: 0 }} className={`pointer-events-none absolute left-0 -z-10 ${line ? '' : 'top-0'} ${className}`} initial={start.current ? place(start.current) : false} animate={place(box)} transition={{ type: 'spring', stiffness: 500, damping: 42 }} />}
    </>
  );
}

export { m, AnimatePresence };
