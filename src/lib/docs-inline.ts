/** Docs text with `[label](link)` in it, split into plain parts and links. A link is an https address
 *  or a path on this site; anything else stays as the text it was written as. */
export function inlineParts(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[([^\]\n]+)\]\(((?:https:\/\/|\/(?!\/))[^\s)]+)\)/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1], href: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length || !out.length) out.push({ text: text.slice(last) });
  return out;
}

/** The paragraphs of a docs page. Text is split on blank lines; a fenced code block stays whole. */
export function docBlocks(content: string): string[] {
  return content.split(/(```[\s\S]*?```)/).flatMap((part) => (part.startsWith('```') ? [part] : part.split('\n\n').map((p) => p.trim()).filter(Boolean)));
}
