'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Moon, Sun, Menu, X, Volume2, VolumeX } from 'lucide-react';
import { useTheme } from '@/components/providers/theme-provider';
import { sfx } from '@/lib/sounds';
import { getChainMeta } from '@/utils/constants/chains';
import { NotificationBell } from './NotificationBell';

const walletFont = { fontFamily: 'var(--font-departure-mono)' };

/** Inner component that receives RainbowKit render props — hooks are safe here */
function WalletButtonInner({ account, chain, openAccountModal, openChainModal, openConnectModal, authenticationStatus, mounted }: {
  account?: { displayName: string };
  chain?: { id: number; unsupported?: boolean; name?: string };
  openAccountModal: () => void;
  openChainModal: () => void;
  openConnectModal: () => void;
  authenticationStatus?: string;
  mounted: boolean;
}) {
  const connected = mounted && account && chain;
  const needsAuth = connected && (authenticationStatus === 'unauthenticated');

  if (!connected) {
    return (
      <button
        onClick={openConnectModal}
        className="h-10 sm:h-12 px-4 bg-transparent text-sm text-foreground hover:opacity-70 transition-opacity"
        style={walletFont}
      >
        Connect
      </button>
    );
  }

  // RainbowKit disables openChainModal/openAccountModal when SIWE auth is
  // not 'authenticated' (they become noop). Fall back to openConnectModal
  // which triggers the SIWE sign-in flow.
  const handleChainClick = needsAuth ? openConnectModal : openChainModal;
  const handleAccountClick = needsAuth ? openConnectModal : openAccountModal;

  const meta = getChainMeta(chain.id);
  const isSupported = !!meta;
  const chainLabel = meta?.name || chain.name || 'Unsupported network';

  return (
    <div className="flex items-center gap-2">
      {/* Network Switcher */}
      <button
        onClick={handleChainClick}
        style={walletFont}
        className={`h-10 sm:h-12 px-3 text-sm flex items-center gap-2 transition-opacity ${
          isSupported
            ? 'bg-transparent text-foreground hover:opacity-70'
            : 'bg-transparent text-red-600 dark:text-red-400 hover:opacity-70'
        }`}
      >
        {meta ? (
          <Image src={meta.logo} alt={meta.name} width={18} height={18} className="rounded-full shrink-0" />
        ) : (
          <span className="w-2 h-2 rounded-full bg-red-500" />
        )}
        {chainLabel}
      </button>

      {/* Account Button */}
      <button
        onClick={handleAccountClick}
        className="h-10 sm:h-12 px-4 bg-transparent text-sm text-foreground hover:opacity-70 transition-opacity"
        style={walletFont}
      >
        {account.displayName}
      </button>
    </div>
  );
}

function WalletButton() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [ConnectButton, setConnectButton] = useState<any>(null);

  useEffect(() => {
    import('@rainbow-me/rainbowkit').then((mod) => {
      setConnectButton(() => mod.ConnectButton);
    });
  }, []);

  if (!ConnectButton) {
    return (
      <button
        className="h-10 sm:h-12 px-4 bg-transparent text-sm text-foreground hover:opacity-70 transition-opacity"
        style={walletFont}
      >
        Connect
      </button>
    );
  }

  return (
    <ConnectButton.Custom>
      {(props: Parameters<typeof WalletButtonInner>[0]) => <WalletButtonInner {...props} />}
    </ConnectButton.Custom>
  );
}

type NavLink = { href: string; label: string; highlight?: boolean; shimmer?: boolean; sparkle?: boolean };

const NAV_LINKS: NavLink[] = [
  { href: '/', label: 'Home' },
  { href: '/booa', label: 'Collection' },
  { href: '/studio', label: 'Studio' },
  // The ones with an effect sit together at the end, the two yellow ones side by side
  { href: '/migrate', label: 'Migrate', shimmer: true },
  { href: '/agent-cards', label: 'Agent Cards', sparkle: true },
  { href: '/agentbind', label: 'AgentBind', sparkle: true },
];

const ACCOUNT_LINKS: NavLink[] = [
  { href: '/studio/my-booas', label: 'My BOOAs' },
];

export function Header() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => sfx.isEnabled());

  // Lock body scroll when menu is open
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  return (
    <>
      <div className="p-4 md:p-8 lg:p-12 bg-background">
        <div className="w-full lg:grid lg:grid-cols-12">
          <div className="hidden lg:block lg:col-span-1" />
          <div className="lg:col-span-10">
            {/* Three columns on md+: the nav sits in the middle column, so the
                icon group on the right can grow (bell, chain, address) without
                ever overlapping it — an absolutely centered nav could. */}
            <div className="flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
              {/* Hamburger — mobile only */}
              <button
                onClick={() => setMenuOpen(true)}
                className="md:hidden h-10 w-10 flex items-center justify-center text-foreground shrink-0"
                aria-label="Open menu"
              >
                <Menu size={24} />
              </button>

              <div
                style={{ width: '98px', height: '28px', position: 'relative' }}
                onClick={() => router.replace('/')}
                className="cursor-pointer shrink-0"
              >
                <Image
                  src="/booalogo.svg"
                  alt="Logo"
                  fill
                  sizes="98px"
                  loading="eager"
                  className="object-contain block dark:hidden"
                />
                <Image
                  src="/booalogo-dark.svg"
                  alt="Logo"
                  fill
                  sizes="98px"
                  loading="eager"
                  className="object-contain hidden dark:block"
                />
              </div>
              </div>
              <nav className="hidden md:flex items-center justify-center gap-4 lg:gap-6 whitespace-nowrap">
                {NAV_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`text-sm transition-colors ${
                      link.shimmer
                        ? 'rainbow-shimmer font-semibold hover:opacity-80'
                        : link.sparkle
                          ? 'star-new text-muted-foreground hover:text-foreground'
                        : link.highlight
                          ? 'text-green-600 dark:text-green-500 hover:text-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                    }`}
                    style={walletFont}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div className="flex items-center justify-end gap-1 sm:gap-2 lg:gap-4 shrink-0">
                <NotificationBell />
                <button
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    sfx.setEnabled(next);
                    if (next) sfx.playToggle(true);
                  }}
                  className="h-10 sm:h-12 px-2 text-neutral-500 hover:text-black dark:hover:text-white transition-colors w-fit"
                  aria-label="Toggle sound"
                >
                  {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
                <button
                  onClick={() => { setTheme(theme === 'dark' ? 'light' : 'dark'); sfx.playClick(); }}
                  className="h-10 sm:h-12 px-2 text-neutral-500 hover:text-black dark:hover:text-white transition-colors w-fit"
                  aria-label="Toggle theme"
                >
                  {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
                </button>
                {ACCOUNT_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="hidden md:inline-flex items-center h-10 sm:h-12 px-2 text-sm text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                    style={walletFont}
                  >
                    {link.label}
                  </Link>
                ))}
                <WalletButton />
              </div>
            </div>
          </div>
          <div className="hidden lg:block lg:col-span-1" />
        </div>
      </div>

      {/* Mobile slide-in menu */}
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-50 bg-black/60 transition-opacity duration-300 md:hidden ${
          menuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMenuOpen(false)}
      />

      {/* Panel */}
      <div
        className={`fixed top-0 left-0 z-50 h-full w-[80%] max-w-xs bg-background border-r-2 border-neutral-700 dark:border-neutral-200 transition-transform duration-300 ease-out md:hidden ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-neutral-700/30 dark:border-neutral-200/30">
          <p className="text-[10px] text-muted-foreground/60 uppercase tracking-widest" style={walletFont}>
            MENU
          </p>
          <button
            onClick={() => setMenuOpen(false)}
            className="h-10 w-10 flex items-center justify-center text-foreground"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex flex-col p-6 gap-6">
          {[...NAV_LINKS, ...ACCOUNT_LINKS].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className={`text-lg transition-colors ${
                link.shimmer
                  ? 'rainbow-shimmer font-semibold hover:opacity-80'
                  : link.sparkle
                    ? 'star-new text-muted-foreground hover:text-foreground self-start'
                  : link.highlight
                    ? 'text-green-600 dark:text-green-500 hover:text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
              }`}
              style={walletFont}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}
