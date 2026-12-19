import { describe, it, expect } from 'vitest';
import { friendlyError } from '@/utils/helpers/friendlyError';

describe('friendlyError', () => {
  it('still reads a status code as a server or rate-limit problem', () => {
    expect(friendlyError('HTTP 503 from upstream')).toBe('Our servers are having a moment. Please try again shortly.');
    expect(friendlyError('Request failed with status 429')).toBe("You're going too fast! Please wait a moment and try again.");
  });

  it('does not mistake digits inside a longer number for a status code', () => {
    for (const msg of [
      'This NFT already has agent #50234. Nothing was sent.',
      'This NFT already has agent #45031. Nothing was sent.',
      'This NFT already has agent #14290. Nothing was sent.',
    ]) expect(friendlyError(msg)).toBe(msg);
  });
});
