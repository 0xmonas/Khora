import { describe, it, expect } from 'vitest';
import { dataImage, listImage, tileImage, tokenMetaFrom } from '@/lib/nft-token';

const SVG = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=';
const encoded = (meta: object) => `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(meta))}`;
const base64 = (meta: object) => `data:application/json;base64,${Buffer.from(JSON.stringify(meta)).toString('base64')}`;

describe('nft token metadata', () => {
  it('reads name, picture and traits from metadata written on chain', () => {
    // The Manings #942: the indexer kept an older copy named "The Manings" with no traits
    const uri = encoded({
      name: 'The Manings #942',
      description: 'The Manings are fully onchain pixel characters, each with their own playable world.',
      image: SVG,
      animation_url: 'data:text/html;base64,PCFkb2N0eXBlIGh0bWw+',
      attributes: [{ trait_type: 'Biome', value: 'Desert' }, { trait_type: 'Level Length', value: 'Large' }],
    });
    expect(tokenMetaFrom(uri)).toEqual({
      name: 'The Manings #942',
      description: 'The Manings are fully onchain pixel characters, each with their own playable world.',
      image: SVG,
      attributes: [{ trait_type: 'Biome', value: 'Desert' }, { trait_type: 'Level Length', value: 'Large' }],
    });
    expect(tokenMetaFrom(base64({ name: 'KILLER #296', image: SVG }))?.name).toBe('KILLER #296');
  });

  it('never follows a link, and keeps no picture that is not an image written on chain', () => {
    expect(tokenMetaFrom('ipfs://Qm/1.json')).toBeNull();
    expect(tokenMetaFrom('https://example.com/1.json')).toBeNull();
    expect(tokenMetaFrom(encoded({ name: 'A #1', image: 'https://example.com/1.png' }))?.image).toBe('');
    expect(tokenMetaFrom(encoded({ name: 'A #1', image: 'data:text/html;base64,AAAA' }))?.image).toBe('');
  });

  it('keeps only plain traits, and only so many', () => {
    const attributes = [{ trait_type: 'Eyes', value: 'Mini eyes' }, { trait_type: 'Level', value: 3 }, { value: 'no type' }, 'junk', ...Array.from({ length: 80 }, (_, i) => ({ trait_type: `T${i}`, value: 'v' }))];
    const meta = tokenMetaFrom(encoded({ name: 'A #1', attributes }));
    expect(meta?.attributes[0]).toEqual({ trait_type: 'Eyes', value: 'Mini eyes' });
    expect(meta?.attributes[1]).toEqual({ trait_type: 'Level', value: '3' });
    expect(meta?.attributes.length).toBe(50);
  });

  it('shows the picture written on chain in the list instead of the indexer thumbnail', () => {
    expect(listImage({ thumbnailUrl: 'https://res.cloudinary.com/x', originalUrl: SVG })).toBe(SVG);
    expect(listImage({ thumbnailUrl: 'https://res.cloudinary.com/x', originalUrl: 'ipfs://Qm/1.png' })).toBe('https://res.cloudinary.com/x');
    expect(listImage({ cachedUrl: 'https://nft-cdn/x' }, 'ipfs://Qm/1.png')).toBe('https://nft-cdn/x');
    expect(listImage({}, 'ipfs://Qm/1.png')).toBe('ipfs://Qm/1.png');
    expect(listImage({ thumbnailUrl: 'https://t', originalUrl: `data:image/svg+xml;base64,${'A'.repeat(70_000)}` })).toBe('https://t');
  });

  it('shows a token whose picture is written on chain through the chain reader, since the indexer copy can be from before a reveal', () => {
    const at = { chainId: 1, contract: '0x2B7377D585D95b29a1F5fe58e580a6C305b1c3C9', tokenId: '496' };
    const json = (image: string) => `data:application/json;base64,${Buffer.from(JSON.stringify({ image })).toString('base64')}`;
    const indexed = () => 'https://res.cloudinary.com/x';
    expect(tileImage(at, json('data:image/svg+xml;base64,PHN2Zy8+'), 'ERC721', indexed)).toEqual({ image: '/api/nft-image?chain=mainnet&contract=0x2b7377d585d95b29a1f5fe58e580a6c305b1c3c9&tokenId=496', onchain: true });
    expect(tileImage(at, 'ipfs://Qm/496.json', 'ERC721', indexed)).toEqual({ image: 'https://res.cloudinary.com/x', onchain: false });
    expect(tileImage({ ...at, chainId: 360 }, json('data:image/svg+xml;base64,PHN2Zy8+'), 'ERC721', () => 'https://t').image).toBe('https://t');
  });

  it('keeps the indexer picture where the chain reader would have none to give', () => {
    const at = { chainId: 1, contract: '0x2B7377D585D95b29a1F5fe58e580a6C305b1c3C9', tokenId: '496' };
    const json = (image: string) => `data:application/json;base64,${Buffer.from(JSON.stringify({ image })).toString('base64')}`;
    // Metadata on chain with its picture on IPFS, a token URI that is a picture itself, an ERC-1155 (no tokenURI)
    expect(tileImage(at, json('ipfs://Qm/496.png'), 'ERC721', () => 'https://t').image).toBe('https://t');
    expect(tileImage(at, 'data:image/svg+xml;base64,PHN2Zy8+', 'ERC721', () => 'https://t').image).toBe('https://t');
    expect(tileImage(at, json('data:image/svg+xml;base64,PHN2Zy8+'), 'ERC1155', () => 'https://t').image).toBe('https://t');
  });

  it('shows a BOOA from its own source, and reads the indexer copy only when it is used', () => {
    let read = 0;
    const indexed = () => { read++; return 'https://t'; };
    expect(tileImage({ chainId: 1, contract: '0xbc48fD45aAaf6549293056606397D351a100b222', tokenId: '398' }, 'data:application/json;base64,eyJ9', 'ERC721', indexed))
      .toEqual({ image: '/api/booa-image/398', onchain: false });
    expect(read).toBe(0);
  });

  it('turns an image written on chain into bytes to serve, and nothing else', () => {
    expect(dataImage('data:image/svg+xml;base64,PHN2Zy8+')).toEqual({ type: 'image/svg+xml', bytes: Buffer.from('<svg/>') });
    expect(dataImage('data:image/svg+xml;utf8,%3Csvg%2F%3E')).toEqual({ type: 'image/svg+xml', bytes: Buffer.from('<svg/>') });
    expect(dataImage('data:image/png;base64,iVBORw0K')?.type).toBe('image/png');
    expect(dataImage('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
    expect(dataImage('https://example.com/x.png')).toBeNull();
  });
});
