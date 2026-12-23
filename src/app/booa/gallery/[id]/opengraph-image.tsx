import { ImageResponse } from 'next/og';
import { isTokenId, readArt } from '@/lib/server/booa';
import { logoUri } from '@/lib/server/logo';

export const revalidate = 3600;
export const contentType = 'image/png';
export const size = { width: 1200, height: 630 };
export const alt = 'BOOA';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const id = Number(raw);
  let src = '';
  let name = '';
  let line = '';
  if (/^(0|[1-9]\d{0,3})$/.test(raw) && isTokenId(id)) {
    try {
      const art = await readArt(id, 'live');
      src = `data:image/svg+xml;base64,${Buffer.from(art.svg).toString('base64')}`;
      const get = (t: string) => art.attributes.find((a) => a.trait_type === t)?.value || '';
      name = get('Name');
      const vibe = get('Vibe');
      line = vibe.length > 140 ? `${vibe.slice(0, vibe.lastIndexOf(' ', 140))}…` : vibe;
    } catch { /* render the plain card below */ }
  }

  const logo = await logoUri();

  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: '#0a0a0a', color: '#fff', fontFamily: 'monospace', padding: 55, alignItems: 'center' }}>
        <div style={{ display: 'flex', width: 520, height: 520, border: '2px solid #333', backgroundColor: '#171717', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={name} width={516} height={516} style={{ imageRendering: 'pixelated' }} />
          ) : (
            <span style={{ fontSize: 96, color: '#333' }}>?</span>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 56, flex: 1 }}>
          <span style={{ fontSize: 56, fontWeight: 'bold', lineHeight: 1.1 }}>{name || 'BOOA'}</span>
          {isTokenId(id) && <span style={{ fontSize: 28, color: '#a3a3a3', marginTop: 16 }}>BOOA #{id}</span>}
          {line && <span style={{ fontSize: 24, color: '#737373', marginTop: 28, lineHeight: 1.35 }}>{line}</span>}
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 48 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="BOOA" width={141} height={36} />
            <span style={{ fontSize: 22, color: '#737373', marginLeft: 20 }}>booa.app</span>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
