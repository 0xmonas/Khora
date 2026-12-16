export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (local) return process.env.NODE_ENV !== 'production';
    if (u.protocol !== 'https:') return false;
    return /(^|\.)booa\.app$/i.test(u.hostname);
  } catch {
    return false;
  }
}
