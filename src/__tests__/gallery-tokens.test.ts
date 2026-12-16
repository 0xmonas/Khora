import { describe, it, expect } from 'vitest';
import { buildGallery, selectGallery } from '@/hooks/useGalleryTokens';

const names = Array.from({ length: 3333 }, (_, i) => (i === 3000 ? 'Ink-Sync' : `Agent ${i}`));

describe('gallery list', () => {
  it('newest starts at the last BOOA and covers the whole collection', () => {
    const list = selectGallery(buildGallery(names, null, 'all'), 'newest', '');
    expect(list).toHaveLength(3333);
    expect(list[0].tokenId).toBe(BigInt(3332));
    expect(list[list.length - 1].tokenId).toBe(BigInt(0));
  });

  it('oldest starts at #0', () => {
    expect(selectGallery(buildGallery(names, null, 'all'), 'oldest', '')[0].tokenId).toBe(BigInt(0));
  });

  it('search finds a BOOA by name anywhere in the collection', () => {
    const hits = selectGallery(buildGallery(names, null, 'all'), 'newest', 'ink-sync');
    expect(hits.map((t) => t.tokenId)).toEqual([BigInt(3000)]);
  });

  it('mine lists only the wallet BOOAs, newest first, and the collection marks them as owned', () => {
    const owned = new Set(['5', '1496', '3200']);
    expect(selectGallery(buildGallery(names, owned, 'mine'), 'newest', '').map((t) => Number(t.tokenId))).toEqual([3200, 1496, 5]);
    expect(buildGallery(names, owned, 'all').filter((t) => t.isOwned)).toHaveLength(3);
  });

  it('agents lists only awakened BOOAs and marks them in the full collection', () => {
    const agents = new Set(['2', '398', '1496']);
    expect(selectGallery(buildGallery(names, null, 'agents', agents), 'oldest', '').map((t) => Number(t.tokenId))).toEqual([2, 398, 1496]);
    expect(buildGallery(names, null, 'all', agents).filter((t) => t.isAgent)).toHaveLength(3);
    expect(buildGallery(names, null, 'agents', null)).toHaveLength(0);
  });

  it('shows the token number until names load', () => {
    expect(buildGallery(null, null, 'all')[7].name).toBe('#7');
  });
});

describe('gallery share links', () => {
  it('reads the token id from /booa/gallery/{id}', async () => {
    const { galleryIdFromPath } = await import('@/hooks/useGalleryTokens');
    expect(galleryIdFromPath('/booa/gallery/1496')).toBe(1496);
    expect(galleryIdFromPath('/booa/gallery/0')).toBe(0);
    expect(galleryIdFromPath('/booa/gallery/3332')).toBe(3332);
  });

  it('ignores the grid, out-of-range ids and anything that is not a plain number', async () => {
    const { galleryIdFromPath } = await import('@/hooks/useGalleryTokens');
    for (const p of ['/booa/gallery', '/booa/gallery/', '/booa/gallery/3333', '/booa/gallery/-1', '/booa/gallery/01', '/booa/gallery/1e3', '/booa/gallery/12/x', '/studio/my-booas']) {
      expect(galleryIdFromPath(p)).toBeNull();
    }
  });
});
