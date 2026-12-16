import { describe, it, expect, vi, afterEach } from 'vitest';
import { isAllowedOrigin } from '@/lib/server/origin';

describe('isAllowedOrigin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts booa.app and its subdomains over https', () => {
    expect(isAllowedOrigin('https://booa.app')).toBe(true);
    expect(isAllowedOrigin('https://www.booa.app')).toBe(true);
  });

  it('accepts a request with no Origin header', () => {
    expect(isAllowedOrigin(null)).toBe(true);
  });

  it('refuses other sites, lookalikes and plain http', () => {
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isAllowedOrigin('https://notbooa.app')).toBe(false);
    expect(isAllowedOrigin('https://booa.app.evil.example')).toBe(false);
    expect(isAllowedOrigin('http://www.booa.app')).toBe(false);
    expect(isAllowedOrigin('not a url')).toBe(false);
  });

  it('accepts localhost while developing', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(isAllowedOrigin('http://localhost:3000')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000')).toBe(true);
  });

  it('refuses localhost in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(isAllowedOrigin('http://localhost:3000')).toBe(false);
    expect(isAllowedOrigin('https://localhost')).toBe(false);
    expect(isAllowedOrigin('http://127.0.0.1:3000')).toBe(false);
  });
});
