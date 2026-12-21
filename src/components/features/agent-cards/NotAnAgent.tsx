import Link from 'next/link';
import { CARD_CHAINS, cardLinks, collectionPath, shortAddress, type CardRef, type UnboundToken } from '@/lib/agent-cards';
import { BoundMoments } from './BoundMoments';

const font = { fontFamily: 'var(--font-departure-mono)' };

/** An NFT that exists but has no agent yet: say so, and show the one step that gives it one.
 *  A BOOA is awakened; any other NFT is bound in AgentBind. */
export function NotAnAgent({ token, at, collection, booa }: { token: UnboundToken; at: CardRef; collection: string; booa: boolean }) {
  const where = { ...at, collection: collection || shortAddress(at.contract) };
  const holder = token.holder && cardLinks({ ...at, holder: token.holder, ubid: null }).holder;
  return (
    <div className="max-w-[1200px] mx-auto px-4 md:px-8 py-6" style={font}>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2.5 text-[11px] tracking-[0.14em] uppercase text-muted-foreground">
        <Link href="/agent-cards" className="hover:text-foreground transition-colors">Agent Cards</Link><span>/</span>
        <Link href={collectionPath(where)} className="hover:text-foreground transition-colors">{where.collection}</Link><span>/</span>
        <span className="text-foreground" aria-current="page">#{at.tokenId}</span>
      </nav>

      <div className="mt-8 flex flex-wrap items-center gap-8 md:gap-12 rounded-lg border border-neutral-200 dark:border-neutral-800 p-6 md:p-10">
        <div className="w-56 max-w-full aspect-square shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {token.image && <img src={token.image} alt={token.tokenName} className="w-full h-full object-cover grayscale opacity-80" style={{ imageRendering: 'pixelated' }} />}
        </div>
        <div className="flex-1 basis-[320px] min-w-0 space-y-4">
          <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground">{where.collection} · {CARD_CHAINS[at.chain].name}</p>
          <h1 className="text-2xl sm:text-3xl text-foreground break-words">{token.tokenName}</h1>
          <BoundMoments at={at}>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
            This NFT is not an agent yet, so it has no card.{' '}
            {booa ? 'Its holder can awaken it, and the card appears here.' : 'Its holder can bind an agent to it in AgentBind, and the card appears here.'}
          </p>
          {token.holder && (
            <p className="text-xs text-muted-foreground">
              Held by{' '}
              {holder
                ? <a href={holder} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4 decoration-neutral-300 dark:decoration-neutral-700 hover:decoration-current">{shortAddress(token.holder)}</a>
                : shortAddress(token.holder)}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] uppercase tracking-wider">
            <Link href={booa ? `/studio/awaken?token=${at.tokenId}` : '/agentbind'}
              className="px-5 py-2.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 transition-opacity">
              {booa ? 'Awaken this BOOA' : 'Open AgentBind'}
            </Link>
            <Link href={booa ? `/booa/gallery/${at.tokenId}` : collectionPath(where)}
              className="px-5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
              {booa ? 'See it in the gallery' : `Agents in ${where.collection}`}
            </Link>
          </div>
          </BoundMoments>
        </div>
      </div>
    </div>
  );
}
