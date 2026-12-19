'use client';

import { useState } from 'react';
import { sfx } from '@/lib/sounds';

const font = { fontFamily: 'var(--font-departure-mono)' };

export interface PickCategory { label: string; items: string[] }

/**
 * A titled card for picking tags from categories: the picked ones on top, a search, and the
 * categories below. My BOOAs and Bridge both use it, so the two forms look and behave alike.
 */
export function PickList({ title, cats, max, picked, onChange, original = [], keep = false, onKeep, allowCustom = false }: {
  title: string; cats: PickCategory[]; max?: number; picked: string[]; onChange: (v: string[]) => void;
  original?: string[]; keep?: boolean; onKeep?: (v: boolean) => void; allowCustom?: boolean;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const lq = q.toLowerCase();
  const full = max !== undefined && picked.length >= max;
  const toggle = (item: string) => {
    sfx.playClick();
    if (picked.includes(item)) return onChange(picked.filter((p) => p !== item));
    if (full) return;
    onChange([...picked, item]);
  };
  const addCustom = () => {
    const value = custom.trim();
    if (!value || picked.includes(value) || full) return;
    onChange([...picked, value]);
    setCustom('');
  };
  return (
    <div className="space-y-2 rounded-md border border-neutral-200 dark:border-neutral-800 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-foreground" style={font}>{title}</span>
        <span className="text-[10px] text-muted-foreground/60" style={font}>{max !== undefined ? `${picked.length}/${max}` : `${picked.length} picked`}</span>
      </div>
      {original.length > 0 && onKeep && (
        <div className="flex items-start justify-between gap-2">
          <p className="text-[10px] text-muted-foreground/60 line-clamp-2" style={font} title={original.join(', ')}>
            Mint: {original.join(' · ')}
          </p>
          <button onClick={() => { sfx.playClick(); onKeep(!keep); }} disabled={picked.length === 0} title={picked.length === 0 ? 'Nothing picked, mint values stay' : keep ? 'Your picks are added to the mint values' : 'Your picks replace the mint values'}
            className={`text-[10px] px-2 py-0.5 rounded-md border shrink-0 transition-colors disabled:opacity-40 ${keep ? 'border-neutral-900 dark:border-neutral-100 text-foreground' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`} style={font}>
            {picked.length === 0 ? 'mint stays' : keep ? 'keeps mint' : 'replaces mint'}
          </button>
        </div>
      )}
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {picked.map((p) => (
            <button key={p} onClick={() => toggle(p)} className="text-[10px] px-2 py-0.5 rounded-md bg-neutral-900 dark:bg-neutral-700 text-white hover:opacity-80" style={font}>
              {p} ×
            </button>
          ))}
        </div>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${title}`}
        className="w-full text-[11px] px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font} />
      <div className="max-h-44 overflow-y-auto rounded-md border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
        {cats.map((c) => {
          const items = lq ? c.items.filter((i) => i.toLowerCase().includes(lq)) : c.items;
          if (items.length === 0) return null;
          const isOpen = !!lq || open === c.label;
          return (
            <div key={c.label}>
              <button onClick={() => setOpen(isOpen && !lq ? null : c.label)} className="w-full text-left text-[10px] px-2 py-1.5 text-muted-foreground hover:text-foreground" style={font}>
                {c.label} <span className="opacity-50">({items.length})</span>
              </button>
              {isOpen && (
                <div className="flex flex-wrap gap-1 px-2 pb-2">
                  {items.map((i) => {
                    const on = picked.includes(i);
                    return (
                      <button key={i} onClick={() => toggle(i)} disabled={!on && full}
                        className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors disabled:opacity-30 ${on ? 'border-neutral-900 dark:border-neutral-100 text-foreground' : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'}`} style={font}>
                        {i}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {allowCustom && (
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Add your own and press Enter" aria-label={`Add your own to ${title}`}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
          className="w-full text-[11px] px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent outline-none focus:border-neutral-400 dark:focus:border-neutral-600" style={font} />
      )}
    </div>
  );
}
