import { describe, it, expect } from 'vitest';
import { nftOriginTokenId, toERC8004 } from '@/utils/helpers/exportFormats';

const ENS = '79233663829379634837589865448569342784712482819484549289560981379859480642508';

describe('nftOrigin tokenId', () => {
  it('keeps small ids as numbers, so existing records read the same', () => {
    expect(nftOriginTokenId('42')).toBe(42);
    expect(nftOriginTokenId('120000005')).toBe(120000005);
  });

  it('keeps ids past 2^53 exact instead of rounding them', () => {
    expect(nftOriginTokenId(ENS)).toBe(ENS);
    const reg = toERC8004(
      { name: 'x', description: '', creature: '', vibe: '', emoji: '', personality: [], boundaries: [], skills: [], domains: [], services: [], image: '' } as never,
      { contract: 'eip155:1:0x57f1887a8bf19b14fc0df6fd9b2acc9af147ea85', tokenId: nftOriginTokenId(ENS), originalOwner: '0x0000000000000000000000000000000000000001' },
    );
    expect(JSON.stringify(reg)).toContain(`"tokenId":"${ENS}"`);
  });
});
