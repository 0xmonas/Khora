'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, Download } from 'lucide-react';
import { toPng } from 'html-to-image';
import { CARD_CHAINS, PICTURES, SAMPLE, cardGradient, cardLinks, cardPath, collectionPath, explorerAddress, formatDay, inkOn, numberColour, pictureColours, wash, shortAddress, type AgentCard, type CardColours } from '@/lib/agent-cards';
import { AgentCardFace, Stars, cardStats, display, figure, mono, type CardCharacter, type CardScores } from './AgentCardFace';
import { bindingLinks } from '@/components/features/AgentBindingCard';
import type { Persona } from '@/lib/agent-persona';
import type { CardWallets } from '@/lib/server/card-wallets';
import { CopyChip } from '@/components/features/connect/ConnectActions';
import { InfoTip } from './ListParts';
import { getAdapterAddress } from '@/lib/contracts/booa-adapter';

export function AgentCardView({ card, art, liveArt, colours: given, scores, character, persona, wallets }: {
  card: AgentCard;
  art: string | null;
  liveArt: boolean;
  colours: CardColours | null;
  scores: CardScores | null;
  character: CardCharacter | null;
  persona: Persona | null;
  /** The live wallet facts; left out for a BOOA agent registered before the adapter. */
  wallets?: CardWallets | null;
}) {
  // The card takes its colours from the picture itself: a soft two-colour gradient (two greys when the
  // picture has no colour), and the picture's own background, which spreads out from its square.
  const [colours, setColours] = useState<CardColours>(given ?? { accents: [], background: null });
  const [accent, toward] = cardGradient(colours.accents);
  const fill = `linear-gradient(105deg, ${accent} 0%, ${toward} 100%)`;
  const ground = colours.background;
  // The poster is the picture's own background from edge to edge, so the square has no edge to see; the
  // picture's colours come in from the left as a wash. Text takes whichever ink reads on that background.
  const dark = inkOn(ground) === 'dark';
  const quiet = dark ? 'rgba(10,10,10,0.6)' : '#8a8a8a';
  useEffect(() => {
    // Pixels can only be read from a picture served by us or carried inline
    if (given || !art || art.startsWith('https://')) return;
    const img = document.createElement('img');
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SAMPLE;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        // Pixels are picked, not averaged: blending a dithered picture's neighbours dulls every colour in it
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
        setColours(pictureColours(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE));
      } catch { /* a picture that cannot be read keeps the grey */ }
    };
    img.src = art;
    return () => { img.onload = null; };
  }, [art, given]);
  const posterRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState('');
  const chain = CARD_CHAINS[card.chain].name;
  const stats = cardStats(scores);
  const about = persona?.description || card.about;
  // Each fact with the place it can be checked: the chain's explorer, the adapter that holds the binding
  const links = cardLinks(card);
  const adapter = getAdapterAddress(CARD_CHAINS[card.chain].id);
  // An agent registered before the adapter lives on the chain it was registered on, not the NFT's
  const scan = bindingLinks(card.notBound?.chainId ?? CARD_CHAINS[card.chain].id, card.agentId, adapter ?? card.contract);
  const at = (a: string) => explorerAddress(card.chain, a);
  const short = (a: string | null | undefined) => (a ? shortAddress(a) : 'None');
  const EARLIER = 'Set before this holder got the NFT. It stays with the agent after a sale, so payments and signatures meant for the agent go to it. The holder can change or remove it.';
  // Each row: its words, where it can be checked, what its copy button takes (the whole address, or the link),
  // an explanation behind an info mark, and a note that stays in sight (a warning, or what could not be checked)
  const facts: { k: string; v: string; href: string | null; copy?: string; tip?: string; note?: string; warn?: boolean }[] = [
    { k: 'HOLDER', v: card.holder ? shortAddress(card.holder) : 'Unknown', href: links.holder, copy: card.holder ?? undefined },
  ];
  if (wallets !== undefined) {
    const by = wallets?.managedBy;
    facts.push({ k: 'MANAGED BY', v: !by ? 'Could not check' : by.length === 0 ? 'Holder' : `${shortAddress(by[0])}${by.length > 1 ? ` +${by.length - 1}` : ''}`, href: by?.[0] ? at(by[0]) : null,
      copy: by?.[0], tip: 'Who the holder lets manage this agent through delegate.xyz. With nobody else, the holder does. It ends when the NFT changes hands.' });
  }
  // A wallet whose story could not be read says so; nothing unread reads as fine
  const CHECK = 'Could not check when it was set.';
  const originNote = (origin: string | undefined) => (origin === 'earlier-holder' ? EARLIER : wallets === undefined ? undefined : origin === 'this-holder' ? undefined : CHECK);
  facts.push({ k: 'AGENT WALLET', v: short(card.agentWallet), href: card.agentWallet ? at(card.agentWallet) : null, copy: card.agentWallet ?? undefined,
    tip: 'The wallet on the agent\u2019s ERC-8004 record. It stays with the agent when the NFT is sold; the holder can change or remove it.',
    note: card.agentWallet ? originNote(wallets?.agentWallet?.origin) : undefined, warn: wallets?.agentWallet?.origin === 'earlier-holder' });
  if (card.operatingWallet) {
    const o = wallets?.operatingWallet?.origin;
    const v = card.operatingWallet.verified;
    facts.push({ k: 'OPERATING WALLET', v: `${shortAddress(card.operatingWallet.address)}${v ? '' : v === false ? ' · not verified' : ' · unchecked'}`, href: at(card.operatingWallet.address), copy: card.operatingWallet.address,
      tip: 'The wallet the adapter\u2019s lighter record names. It counts once that wallet points back at the agent.',
      note: [v === false && 'Not verified: this wallet has not pointed back at the agent.', v === null && 'Could not check whether this wallet points back at the agent.', originNote(o)].filter(Boolean).join(' ') || undefined,
      warn: v !== true || o === 'earlier-holder' });
  }
  if (wallets !== undefined) {
    const a = wallets?.nftAccount;
    facts.push({ k: 'NFT WALLET (6551)', v: a ? `${shortAddress(a.address)} · ${a.active === null ? 'Could not check' : a.active ? 'Active' : 'Not active'}` : 'Could not check', href: a ? at(a.address) : null,
      copy: a?.address, tip: 'The NFT\u2019s own wallet (ERC-6551), as Tokenbound opens it. Active means it has been opened on chain, not that anyone uses it. Other account code gives other addresses.' });
  }
  facts.push({ k: 'HOME', v: chain, href: links.token, copy: links.token });
  facts.push(card.notBound
    ? { k: 'NOT BOUND', v: [card.notBound.chainName, card.notBound.at && formatDay(card.notBound.at)].filter(Boolean).join(' · '), href: scan.agent, copy: scan.agent ?? undefined }
    : { k: 'BOUND', v: card.boundAt ? formatDay(card.boundAt) : 'Yes', href: adapter ? scan.contract : null, copy: adapter ? scan.contract ?? undefined : undefined });
  // Other sites are shown by their logo. Adapterscan publishes none, so it is named in the credit line.
  const elsewhere: { name: string; href: string | null; logo: string; darkLogo?: string; flip: string }[] = [
    { name: 'OpenSea', href: links.opensea, logo: '/openseatransparent.svg', flip: 'invert dark:invert-0' },
    { name: '8004scan', href: scan.agent, logo: '/8004scan.svg', flip: 'dark:invert' },
    { name: 'Etherscan', href: card.chain === 'mainnet' ? links.token : null, logo: '/etherscan.svg', darkLogo: '/etherscan-light.svg', flip: '' },
  ];
  const profile = links.profile ?? links.collection;
  const out = 'inline-flex items-center gap-1 hover:text-foreground transition-colors underline decoration-neutral-300 dark:decoration-neutral-700 underline-offset-4 hover:decoration-current';

  // The picture as the page shows it. A picture kept on another site is copied in the first time the card
  // is saved: Adapterscan's through our own address, since it lets no other site read it; any other
  // straight from its site, which decides whether that is allowed.
  const [shown, setShown] = useState(art);
  const save = async (el: HTMLElement | null, name: string) => {
    if (!el) return;
    setNote('');
    if (shown?.startsWith('https://')) {
      const host = new URL(shown).host;
      const ours = shown.startsWith(PICTURES);
      try {
        const res = await fetch(ours ? `${cardPath(card)}/picture` : shown);
        const blob = await res.blob();
        if (!res.ok || !blob.type.startsWith('image/') || blob.size > 5_000_000) throw new Error(`${res.status} ${blob.type}`);
        const inline = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        setShown(inline);
        // Let the picture swap in before the card is captured
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      } catch (e) {
        console.warn(`[agent-cards] the picture from ${host} could not be copied`, e);
        setNote(ours ? 'Could not save: the picture did not load. Try again in a moment.' : `Could not save: ${host} keeps this picture and does not let other sites copy it. Nothing is wrong with your browser or with booa.app.`);
        return;
      }
    }
    try {
      // No cache-busting query: the picture routes refuse parameters they do not know, and every picture
      // here is ours or already inline
      const url = await toPng(el, { pixelRatio: 2 });
      const a = document.createElement('a');
      a.href = url; a.download = `${name}.png`; a.click();
    } catch (e) {
      console.warn('[agent-cards] the card could not be drawn into an image', e);
      setNote('Could not save: this browser could not draw the card into an image. Try again, or try another browser.');
    }
  };
  const saveButton = 'inline-flex items-center gap-2 px-4 py-2 rounded-md text-[11px] uppercase tracking-wider transition-[opacity,background-color,transform] duration-150 active:scale-[0.96]';
  const file = `${card.collection || 'agent'}-${card.tokenId}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  // The poster, drawn once on the page and again, scaled down, as the preview of what is saved
  const posterStyle = { background: ground ?? '#0a0a0a', color: dark ? '#0a0a0a' : '#ffffff' };
  const posterBody = (
    <>
        <div className="max-w-[1200px] mx-auto px-4 md:px-8">
          <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2.5 py-4 text-[11px] tracking-[0.14em] uppercase" style={{ color: quiet }}>
            <Link href="/agent-cards" className="hover:opacity-70 transition-opacity">Agent Cards</Link><span>/</span>
            <Link href={collectionPath(card)} className="hover:opacity-70 transition-opacity">{card.collection || shortAddress(card.contract)}</Link><span>/</span>
            <span style={{ color: dark ? '#0a0a0a' : '#ffffff' }} aria-current="page">#{card.tokenId}</span>
          </nav>
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="relative z-10 flex-1 basis-[420px] min-w-0 py-10 md:py-14 flex flex-col gap-5">
              <h1 className="text-6xl sm:text-8xl lg:text-[132px] leading-[0.86] break-words" style={display}>{card.tokenName}</h1>
              {card.ownName && <span className="self-start px-3 py-1 text-2xl sm:text-3xl leading-none text-white" style={{ ...display, background: fill }}>{card.ownName}</span>}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 mt-2 text-[11px] tracking-[0.12em] uppercase">
                <span className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md ${dark ? 'bg-[#0a0a0a] text-white' : 'bg-white text-black'}`}><span className={`w-1.5 h-1.5 rounded-full ${card.notBound ? 'bg-neutral-400' : 'bg-green-500'}`} />{card.notBound ? 'Not bound' : 'Awake'} · Agent #{card.agentId}</span>
                <Stars count={card.stars} size={30} dim={quiet} onLight={dark} />
              </div>
            </div>
            <div className="relative flex-none w-full sm:w-[420px] aspect-square self-end">
              {/* The picture's colours wash in from the left and are gone exactly where the picture begins */}
              <span aria-hidden className="hidden sm:block absolute -top-40 bottom-0 right-full w-[100vw] pointer-events-none"
                style={{ background: wash(accent, toward, 0.45, (t) => `calc(100% - ${Math.round((1 - t) * 1000)}px)`) }} />
              {/* The score, large, beside the picture */}
              {scores && <span aria-hidden className="hidden sm:block absolute right-full mr-3 -bottom-8 text-[270px] leading-none select-none whitespace-nowrap" style={{ ...display, color: numberColour(colours.bright ?? accent, ground ?? '#0a0a0a') }}>{Math.round(scores.overall)}</span>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shown && <img src={shown} alt={card.tokenName} className="absolute inset-0 w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />}
            </div>
          </div>
        </div>
        {stats.length > 0 && (
          <div className="relative text-white" style={{ background: fill }}>
            <dl className="max-w-[1200px] mx-auto px-4 md:px-8 grid grid-cols-3 sm:grid-cols-6 gap-x-6">
              {stats.map(([k, v]) => (
                <div key={k} className="py-5 flex flex-col gap-1"><dt className="text-[10px] tracking-[0.18em] opacity-75">{k}</dt><dd className="text-5xl sm:text-6xl leading-none" style={figure}>{v}</dd></div>
              ))}
            </dl>
          </div>
        )}
    </>
  );
  return (
    <div style={mono}>
      {/* The poster */}
      <div ref={posterRef} className="overflow-hidden" style={posterStyle}>{posterBody}</div>

      <div className="max-w-[1200px] mx-auto px-4 md:px-8 py-12 flex flex-wrap gap-x-16 gap-y-10">
        <div className="flex-[3] basis-[420px] min-w-0 space-y-4">
          {/* Named by the field the words come from: a persona, or the record's plain description */}
          {(persona || about) && <h2 className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground">{persona?.description ? persona.label : 'Description'}</h2>}
          {about && <p className="text-lg leading-relaxed text-foreground" style={{ overflowWrap: 'anywhere' }}>{about}</p>}
          {persona?.lines.map((l) => (
            <div key={l.label} className="space-y-1">
              <h3 className="text-[10px] tracking-[0.16em] uppercase text-muted-foreground">{l.label}</h3>
              <p className="text-[13px] leading-relaxed text-foreground/85" style={{ overflowWrap: 'anywhere' }}>{l.text}</p>
            </div>
          ))}
          {persona && persona.groups.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-neutral-200 dark:border-neutral-800">
              {persona.groups.map((g) => (
                <div key={g.label} className="space-y-2">
                  <h3 className="text-[10px] tracking-[0.16em] uppercase text-muted-foreground">{g.label} <span className="opacity-60">{g.items.length}</span></h3>
                  <ul className="flex flex-wrap gap-1.5 text-xs">
                    {g.items.map((t) => <li key={t} className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-foreground" style={{ overflowWrap: 'anywhere' }}>{t}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {!persona && card.services.length > 0 && (
            <ul className="flex flex-wrap gap-2 pt-2 text-xs">
              {card.services.map((t) => <li key={t} className="px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-foreground">{t}</li>)}
            </ul>
          )}
          {persona && (
            <p className="text-[11px] leading-relaxed text-muted-foreground/80">
              {persona.source === 'collection'
                ? 'The character this NFT carries, read from the BOOA contract.'
                : 'What this agent wrote into its ERC-8004 registration, read from the chain.'}
            </p>
          )}
        </div>
        <div className="flex-[2] basis-[280px] min-w-0">
          <dl>
          {facts.map(({ k, v, href, copy, tip, note, warn }) => (
            <div key={k} className="py-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between gap-4">
                <dt className="inline-flex shrink-0 items-center gap-1.5 text-[10px] tracking-[0.16em] text-muted-foreground">{k}{tip && <InfoTip text={tip} label={`About ${k.toLowerCase()}`} />}</dt>
                <dd className="inline-flex items-center gap-1 text-right text-sm text-foreground">
                  {href ? <a href={href} target="_blank" rel="noopener noreferrer" className={out}>{v}<ArrowUpRight className="w-3 h-3" aria-hidden /></a> : v}
                  {copy && <CopyChip text={copy} label={`${k.toLowerCase()} ${href === copy ? 'link' : 'address'}`} />}
                </dd>
              </div>
              {note && <p className={`pt-1.5 text-[11px] leading-relaxed ${warn ? 'text-[#b88400] dark:text-[#f5b800]' : 'text-muted-foreground/80'}`}>{note}</p>}
            </div>
          ))}
          </dl>
          <div className="flex flex-wrap gap-2 pt-5">
            {elsewhere.map((site) => site.href && (
              <a key={site.name} href={site.href} target="_blank" rel="noopener noreferrer" aria-label={`Open on ${site.name}`} title={site.name}
                className="grid place-items-center w-9 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors">
                <Image src={site.logo} alt="" width={16} height={16} className={site.darkLogo ? 'dark:hidden' : site.flip} />
                {site.darkLogo && <Image src={site.darkLogo} alt="" width={16} height={16} className="hidden dark:block" />}
              </a>
            ))}
          </div>
          <p className="pt-5 text-[11px] leading-relaxed text-muted-foreground/80">
            {card.notBound
              ? <>Registered with ERC-8004 on {card.notBound.chainName} before Adapter8004: it names this BOOA but belongs to a wallet and does not follow the NFT. Scores from 8004scan. Picture read from the NFT&apos;s own contract.</>
              : <>Profile and stars from <a href={profile} target="_blank" rel="noopener noreferrer" className={out}>Adapterscan</a>. Scores from 8004scan. {liveArt ? 'Picture read from the NFT\u2019s own contract.' : 'Picture as Adapterscan keeps it.'}</>}
          </p>
        </div>
      </div>

      {/* What can be saved, each shown as it will be saved */}
      <section aria-labelledby="save-title" className="max-w-[1200px] mx-auto px-4 md:px-8 pb-16 space-y-5">
        <h2 id="save-title" className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground">Save</h2>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[420px_minmax(0,1fr)] items-start">
          <figure className="space-y-3 min-w-0">
            <FitWidth width={420}>
              <AgentCardFace ref={cardRef} card={card} art={shown} colours={colours} scores={scores} character={character} persona={persona} />
            </FitWidth>
            <figcaption className="flex flex-wrap items-center justify-between gap-3 max-w-[420px]">
              <span className="text-[11px] text-muted-foreground">Card · PNG</span>
              <button onClick={() => save(cardRef.current, `${file}-card`)} className={`${saveButton} bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90`}>
                <Download className="w-3.5 h-3.5" aria-hidden /> Download card
              </button>
            </figcaption>
          </figure>
          <figure className="space-y-3 min-w-0">
            <PosterPreview source={posterRef} style={posterStyle}>{posterBody}</PosterPreview>
            <figcaption className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-muted-foreground">Poster · PNG, as wide as this page</span>
              <button onClick={() => save(posterRef.current, `${file}-poster`)} className={`${saveButton} border border-neutral-200 dark:border-neutral-800 text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800`}>
                <Download className="w-3.5 h-3.5" aria-hidden /> Download poster
              </button>
            </figcaption>
          </figure>
        </div>
        <p role="status" className="text-xs text-red-400">{note}</p>
      </section>
    </div>
  );
}

/** The poster as it will be saved, scaled down to its column. It is drawn at the poster's own width, so it
 *  wraps and sizes the same way, and is left out of reading and tabbing: the poster above is the real one. */
const MAX_PREVIEW = 640;
function PosterPreview({ source, style, children }: { source: React.RefObject<HTMLDivElement | null>; style: React.CSSProperties; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 600, scale: 0.4 });
  useEffect(() => {
    const src = source.current;
    const el = box.current;
    if (!src || !el) return;
    el.setAttribute('inert', '');
    // As wide as its column, and never taller than the card beside it: on a phone the poster is a tall page
    const measure = () => setSize({ w: src.offsetWidth, h: src.offsetHeight, scale: Math.min(el.parentElement!.clientWidth / Math.max(1, src.offsetWidth), MAX_PREVIEW / Math.max(1, src.offsetHeight)) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(src);
    watch.observe(el.parentElement!);
    return () => watch.disconnect();
  }, [source]);
  return (
    <div ref={box} aria-hidden className="relative max-w-full overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800" style={{ width: Math.round(size.w * size.scale), height: Math.round(size.h * size.scale) }}>
      <div className="absolute left-0 top-0 origin-top-left pointer-events-none select-none overflow-hidden" style={{ ...style, width: size.w, transform: `scale(${size.scale})` }}>{children}</div>
    </div>
  );
}

/** Shows something of a fixed width smaller on a narrow screen, as it is, instead of squeezing it: the card
 *  keeps its own layout, and what is saved is the card at its own size. */
function FitWidth({ width, children }: { width: number; children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, h: 0 });
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => setFit({ scale: Math.min(1, o.clientWidth / width), h: i.offsetHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(o);
    watch.observe(i);
    return () => watch.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="w-full" style={{ maxWidth: width, height: fit.h ? Math.round(fit.h * fit.scale) : undefined }}>
      <div ref={inner} className="origin-top-left" style={{ width, transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined }}>{children}</div>
    </div>
  );
}
