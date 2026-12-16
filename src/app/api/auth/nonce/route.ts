import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { randomBytes } from 'crypto';
import { sessionOptions, type SessionData } from '@/lib/session';

export async function GET(request: Request) {
  // Issuing a nonce resets the session, so only this site's own fetch may reach it:
  // not a link or form on another site, and not a page navigation. Browsers that send
  // no Sec-Fetch headers (and non-browser clients) pass.
  const site = request.headers.get('sec-fetch-site');
  if ((site && site !== 'same-origin') || request.headers.get('sec-fetch-mode') === 'navigate') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);

  const nonce = randomBytes(16).toString('hex');

  session.nonce = nonce;
  session.address = undefined;
  session.chainId = undefined;
  await session.save();

  return NextResponse.json({ nonce });
}
