import Link from 'next/link';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';

const font = { fontFamily: 'var(--font-departure-mono)' };

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-background shadow-sm overflow-hidden">
          <div className="p-6 space-y-5 text-center">
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Page not found</p>
              <h1 className="text-5xl text-foreground" style={font}>404</h1>
              <p className="text-base text-foreground" style={font}>Nothing lives here</p>
              <p className="text-xs text-muted-foreground leading-relaxed" style={font}>
                This page doesn&apos;t exist. <Link href="/booa/gallery/404" className="underline hover:text-foreground">BOOA #404</Link> does, though.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Link href="/" className="text-[11px] uppercase tracking-wider px-4 py-2.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity" style={font}>
                Back home
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Link href="/booa/gallery" className="text-[11px] uppercase tracking-wider px-3 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors" style={font}>
                  Gallery
                </Link>
                <Link href="/studio/my-booas" className="text-[11px] uppercase tracking-wider px-3 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors" style={font}>
                  My BOOAs
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
