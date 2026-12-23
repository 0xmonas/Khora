import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** The logo for a dark ground, for pictures drawn on the server. Every route that uses it lists the file in next.config. */
export async function logoUri(): Promise<string> {
  const svg = await readFile(join(process.cwd(), 'public/booalogo-dark.svg'));
  return `data:image/svg+xml;base64,${svg.toString('base64')}`;
}
