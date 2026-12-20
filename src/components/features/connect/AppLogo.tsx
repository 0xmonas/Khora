import type { ConnectApp } from '@/lib/connect-apps';

/** The app's own mark in a square frame. Artwork drawn as a whole square fills it; a bare glyph sits inside it. */
export function AppLogo({ logo, className = 'w-10 h-10 rounded-[10px]' }: { logo: ConnectApp['logo']; className?: string }) {
  const size = logo.tile ? 'w-full h-full' : 'w-3/5 h-3/5 object-contain';
  return (
    <span className={`grid place-items-center shrink-0 overflow-hidden bg-white dark:bg-neutral-900 ring-1 ring-black/10 dark:ring-white/10 ${className}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/connect-apps/${logo.src}`} alt="" className={`${size} ${logo.dark ? 'dark:hidden' : ''}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo.dark && <img src={`/connect-apps/${logo.dark}`} alt="" className={`${size} hidden dark:block`} />}
    </span>
  );
}
