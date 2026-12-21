'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Info, Search } from 'lucide-react';

// The pieces Agent Cards lists are made of. AgentBind lists a wallet's collections and NFTs with
// the same ones, so both pages look and behave alike.

export const box = 'rounded-lg border border-neutral-200 dark:border-neutral-800';
export const pick = 'h-8 px-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-background text-xs text-foreground';
export const rowClass = `w-full flex items-center gap-4 p-3 text-left ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`;
export const tileClass = `w-full flex items-center gap-3 p-2.5 text-left ${box} hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors`;

/** The big search field with its label above. */
export function SearchField({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className="space-y-2">
      <label htmlFor={id} className="block text-xs text-muted-foreground">{label}</label>
      <div className={`flex items-center gap-3 px-4 h-14 ${box} focus-within:border-neutral-900 dark:focus-within:border-neutral-100 transition-colors`}>
        <Search className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden />
        <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value.slice(0, 80))} autoComplete="off" spellCheck={false}
          placeholder={placeholder}
          className="flex-1 min-w-0 h-full bg-transparent outline-none text-base text-foreground placeholder:text-muted-foreground/60" />
      </div>
    </form>
  );
}

/** What a collection tile holds: its logo, its name, and a line or two about it. */
export function CollectionFace({ name, logo, lines }: { name: string; logo: string | null; lines: (string | number | null | undefined | false)[] }) {
  const [first, ...rest] = lines.filter((l): l is string => typeof l === 'string' && l !== '');
  return (
    <>
      <span className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img src={logo} alt="" loading="lazy" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-foreground truncate">{name}</span>
        {first && <span className="block text-[10px] text-muted-foreground truncate">{first}</span>}
        {rest.map((l) => <span key={l} className="block text-[10px] text-muted-foreground/70 truncate">{l}</span>)}
      </span>
    </>
  );
}

/** What a result row holds: the picture, the token's name, a line under it, and something on the right. */
export function RowFace({ image, title, subtitle, aside }: { image: string | null; title: string; subtitle: string; aside?: ReactNode }) {
  return (
    <>
      <span className="relative w-16 h-16 shrink-0 rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img src={image} alt="" loading="lazy" className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block text-sm text-foreground truncate">{title}</span>
        <span className="block text-[11px] text-muted-foreground truncate">{subtitle}</span>
      </span>
      {aside}
    </>
  );
}

/**
 * The site's dropdown: a button with the choice on it and a list drawn by the page, not by the
 * system, so it looks the same in light and dark. Arrow keys move, Enter picks, Escape closes.
 */
export function Picker<T extends string>({ label, value, options, onChange, disabled, className = pick }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  // Where focus starts when the list opens. Read through a ref: callers pass a new options array each
  // render, and a re-render while the list is open must not move focus back to the choice.
  const start = useRef(0);
  start.current = Math.max(0, options.findIndex((o) => o.value === value));
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    items.current[start.current]?.focus();
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const move = (from: number, by: number) => items.current[(from + by + options.length) % options.length]?.focus();
  const pickOne = (v: T) => { setOpen(false); if (v !== value) onChange(v); };

  return (
    <div ref={root} className="relative inline-flex"
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); (root.current?.querySelector('button') as HTMLButtonElement | null)?.focus(); } }}>
      <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); } }}
        className={`${className} inline-flex items-center justify-between gap-1.5 disabled:opacity-40`}>
        <span className="truncate">{current?.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div id={id} role="listbox" aria-label={label}
          className="absolute right-0 top-full z-30 mt-1 min-w-full w-max max-h-72 overflow-auto rounded-md border border-neutral-200 dark:border-neutral-800 bg-background p-1 shadow-lg">
          {options.map((o, i) => (
            <button key={o.value} ref={(el) => { items.current[i] = el; }} type="button" role="option" aria-selected={o.value === value}
              onClick={() => pickOne(o.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); move(i, 1); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); move(i, -1); }
                else if (e.key === 'Tab') setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-xs outline-none transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800 focus-visible:bg-neutral-100 dark:focus-visible:bg-neutral-800 ${o.value === value ? 'text-foreground' : 'text-muted-foreground'}`}>
              {o.label}
              <Check className={`w-3.5 h-3.5 shrink-0 ${o.value === value ? '' : 'invisible'}`} aria-hidden />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A small info mark whose words show on hover or focus, for an explanation that would crowd the page. */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const id = useId();
  return (
    <span className="group relative inline-flex align-middle">
      <button type="button" aria-label={label} aria-describedby={id}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-100">
        <Info className="w-3 h-3" aria-hidden />
      </button>
      <span id={id} role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-30 mt-1.5 w-64 max-w-[70vw] rounded-md border border-neutral-200 dark:border-neutral-800 bg-background p-2.5 text-[11px] leading-relaxed normal-case tracking-normal text-muted-foreground shadow-lg opacity-0 translate-y-0.5 transition-[opacity,transform] duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0">
        {text}
      </span>
    </span>
  );
}
