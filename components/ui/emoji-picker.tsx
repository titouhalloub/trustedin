import { useVisitorT } from '@/components/platform/visitor';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Smile } from 'lucide-react';
import { cn } from '@/lib/utils';

// The emoji list is large, so it is only downloaded when someone opens it.
const Picker = dynamic(async () => {
  const [{ default: EmojiMart }, { default: data }] = await Promise.all([import('@emoji-mart/react'), import('@emoji-mart/data')]);
  return function LazyPicker(props: any) { return <EmojiMart data={data} {...props} />; };
}, { ssr: false, loading: () => <p role="status" className="rounded-xl bg-popover p-4 text-sm text-muted-foreground shadow-menu">Loading…</p> });

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  /** Open above the button (for composers at the bottom of a window). */
  placement?: 'above' | 'below';
  /** Which edge of the button the panel lines up with. */
  align?: 'left' | 'right';
}

export function EmojiPicker({ onSelect, placement = 'below', align = 'left' }: EmojiPickerProps) {
  const { t } = useVisitorT();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [isOpen]);

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={t('Add an emoji')} title={t('Add an emoji')} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}
        className="grid h-9 w-9 place-items-center rounded-md hover:bg-accent"><Smile aria-hidden className="h-4 w-4" /></button>
      {isOpen && (
        <div className={cn('absolute z-50', placement === 'above' ? 'bottom-full mb-2' : 'top-full mt-2', align === 'right' ? 'end-0' : 'start-0')}>
          <Picker theme={document.documentElement.classList.contains('dark') ? 'dark' : 'light'} previewPosition="none"
            onEmojiSelect={(emoji: any) => { onSelect(emoji.native); setIsOpen(false); }} />
        </div>
      )}
    </div>
  );
}
