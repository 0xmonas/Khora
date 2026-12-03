import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CollectionPage } from '@/components/features/generator/CollectionPage';
import { Header } from '@/components/layouts/Header';
import { Footer } from '@/components/layouts/Footer';
import { getBooaCurrent, isTokenId } from '@/lib/server/booa';

export const revalidate = 300;

type Props = { params: Promise<{ id: string }> };

async function galleryTokenId(params: Props['params']): Promise<number | null> {
  const raw = (await params).id;
  return /^(0|[1-9]\d{0,3})$/.test(raw) && isTokenId(Number(raw)) ? Number(raw) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await galleryTokenId(params);
  if (id === null) notFound();

  let title = `BOOA #${id}`;
  let description = 'A BOOA agent, fully on-chain on Ethereum.';
  try {
    const { attributes } = await getBooaCurrent(id);
    const get = (t: string) => attributes.find((a) => a.trait_type === t)?.value || '';
    if (get('Name')) title = `${get('Emoji') ? `${get('Emoji')} ` : ''}${get('Name')} — BOOA #${id}`;
    description = (get('Description') || [get('Creature'), get('Vibe')].filter(Boolean).join(' · ') || description).slice(0, 200);
  } catch { /* chain read failed — keep the generic title */ }

  const image = `/booa/gallery/${id}/opengraph-image`;
  return {
    title,
    description,
    alternates: { canonical: `/booa/gallery/${id}` },
    openGraph: { title, description, type: 'website', url: `/booa/gallery/${id}` },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function BOOATokenRoute({ params }: Props) {
  if ((await galleryTokenId(params)) === null) notFound();
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <CollectionPage />
      </main>
      <Footer />
    </div>
  );
}
