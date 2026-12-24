// /src/app/layout.tsx
import './globals.css';
import localFont from 'next/font/local';
import { Analytics } from '@vercel/analytics/next';
import { Providers } from '@/components/providers';

const departureMono = localFont({
  src: './fonts/DepartureMono-Regular.woff',
  variable: '--font-departure-mono',
});

const c64Pro = localFont({
  src: './fonts/C64_Pro_Mono.woff2',
  variable: '--font-c64',
});

export const metadata = {
  metadataBase: new URL('https://booa.app'),
  title: 'BOOA',
  description: '3,333 fully onchain agent NFTs in 64x64 pixel art on Ethereum, and open-source tools for agent NFTs.',
  keywords: ['BOOA', 'agent NFTs', 'NFT', 'onchain', 'ERC-8004', 'ERC-8217', 'pixel art', 'Ethereum'],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-16.png', type: 'image/png', sizes: '16x16' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'BOOA',
    description: '3,333 fully onchain agent NFTs in 64x64 pixel art on Ethereum, and open-source tools for agent NFTs.',
    url: 'https://booa.app',
    siteName: 'BOOA',
    images: [{ url: '/og-banner.png', width: 1200, height: 630 }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BOOA',
    description: '3,333 fully onchain agent NFTs in 64x64 pixel art on Ethereum, and open-source tools for agent NFTs.',
    images: ['/og-banner.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${departureMono.variable} ${c64Pro.variable} font-mono min-h-screen flex flex-col`}>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
