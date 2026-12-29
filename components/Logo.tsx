import Image from 'next/image';
import Link from 'next/link';
import lockupLight from '../assets/logo.svg';
import lockupDark from '../assets/logo-dark.svg';
import markLight from '../assets/logo-mark.svg';
import markDark from '../assets/logo-mark-dark.svg';
import { useVisitorT } from '@/components/platform/visitor';

interface LogoProps {
  className?: string;
  /** 'full' = mark + wordmark, 'mark' = disc only (favicons, narrow headers, avatars). */
  variant?: 'full' | 'mark';
  href?: string;
}

/** The one Trustedin logo. Light and dark artwork swap with the theme. */
export default function Logo({ className = '', variant = 'full', href = '/' }: LogoProps) {
  const { t } = useVisitorT();
  const isMark = variant === 'mark';
  const size = isMark ? 'h-8 w-8' : 'h-8 w-auto sm:h-9';
  const dims = isMark ? { width: 64, height: 64 } : { width: 259, height: 64 };
  return (
    <Link href={href} aria-label={t('Trustedin home')} className={`inline-flex items-center ${className}`}>
      <Image src={isMark ? markLight : lockupLight} alt="Trustedin" {...dims} priority className={`${size} dark:hidden`} />
      <Image src={isMark ? markDark : lockupDark} alt="" aria-hidden="true" {...dims} className={`${size} hidden dark:block`} />
    </Link>
  );
}
