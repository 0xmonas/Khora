'use client';

import Image from 'next/image';
import Link from 'next/link';
import { DiscordIcon, GithubIcon, XIcon } from '@/components/ui/SocialIcons';

const footerFont = { fontFamily: 'var(--font-departure-mono)' };
const linkClass = 'text-sm text-neutral-500 hover:text-black dark:hover:text-white transition-colors';
const iconClass = 'text-neutral-500 hover:text-black dark:hover:text-white transition-colors';

const COLLECTIONS = [
  { label: 'NEW', chain: 'Ethereum', url: 'https://opensea.io/collection/booa' },
  { label: 'MIGRATED', chain: 'Shape', url: 'https://opensea.io/collection/booa-old' },
];

export function Footer() {
  return (
    <footer className="bg-background">
      <div className="p-4 md:p-8 lg:p-12">
        <div className="w-full lg:grid lg:grid-cols-12">
          <div className="hidden lg:block lg:col-span-1" />
          <div className="lg:col-span-10 space-y-6">

            {/* NFT Collection row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="text-sm text-neutral-500" style={footerFont}>
                BOOA NFT
              </span>
              {COLLECTIONS.map((c) => (
                <Link
                  key={c.label}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 group"
                >
                  <Image
                    src="/opensea.png"
                    alt="OpenSea"
                    width={18}
                    height={18}
                    className="rounded-full group-hover:opacity-80 transition-opacity"
                  />
                  <span className="text-sm text-neutral-500 group-hover:text-black dark:group-hover:text-white transition-colors" style={footerFont}>
                    {c.chain}
                  </span>
                  <span
                    className={`text-[9px] uppercase tracking-wider px-1 py-px rounded-sm ${
                      c.label === 'NEW'
                        ? 'text-green-600 dark:text-green-500 border border-green-600/40 dark:border-green-500/40'
                        : 'text-neutral-400 border border-neutral-300 dark:border-neutral-700'
                    }`}
                    style={footerFont}
                  >
                    {c.label}
                  </span>
                </Link>
              ))}
            </div>

            {/* Links row */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-sm text-neutral-500" style={footerFont}>
                2026 &copy; BOOA.APP
              </p>
              <div className="flex flex-wrap items-center gap-6">
                <Link href="/blog" className={linkClass} style={footerFont}>
                  Blog
                </Link>
                <Link href="/docs" className={linkClass} style={footerFont}>
                  Docs
                </Link>
                <Link href="/terms" className={linkClass} style={footerFont}>
                  Terms
                </Link>
                <Link href="/privacy" className={linkClass} style={footerFont}>
                  Privacy
                </Link>
                <a
                  href="https://x.com/booanft"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="X"
                  className={iconClass}
                >
                  <XIcon />
                </a>
                <a
                  href="https://discord.gg/ZkvSD5aVbR"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Discord"
                  className={iconClass}
                >
                  <DiscordIcon />
                </a>
                <a
                  href="https://github.com/0xmonas/Khora"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub"
                  className={iconClass}
                >
                  <GithubIcon />
                </a>
              </div>
            </div>

          </div>
          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </div>
    </footer>
  );
}
