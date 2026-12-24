import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const apiDir = join(root, 'src/app/api');

const DOCS = [
  'AGENTS.md',
  'CLAUDE.md',
  'FLOW.md',
  'README.md',
  '.github/SECURITY.md',
  'public/llms.txt',
  'public/skills/SKILL.md',
  'public/skills/references/wallet-setup.md',
  'public/skills/references/security.md',
  'public/skills/references/actions.md',
  'public/skills/references/connect.md',
  'skills/booa-pet/SKILL.md',
  'skills/booa-pet/references/booa-api-contract.md',
  'src/app/docs/content.ts',
  'src/lib/booask/llm.ts',
];

function routes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return routes(p);
    return e.name === 'route.ts' ? ['/' + relative(join(root, 'src/app'), dir).split(sep).join('/')] : [];
  });
}

const ROUTES = routes(apiDir);
const PATTERNS = ROUTES.map((r) => new RegExp('^' + r
  .replace(/\/\[\[\.\.\.[^\]]+\]\]/g, '(/.*)?')
  .replace(/\/\[\.\.\.[^\]]+\]/g, '/.+')
  .replace(/\/\[[^\]]+\]/g, '/[^/]+') + '/?$'));

function mentions(text: string): string[] {
  return [...text.matchAll(/\/api\/[A-Za-z0-9_\-[\]{}.:/<>…]+/g)].map((m) => m[0]
    .replace(/[.,:;)`/[]+$/, '')
    .replace(/\{[^}]+\}|<[^>]+>|\[[^\]]+\]|…/g, 'X'));
}

function known(path: string): boolean {
  return [path, path + '/X', path + '/X/X'].some((p) => PATTERNS.some((rx) => rx.test(p)))
    || ROUTES.some((r) => r.startsWith(path + '/'));
}

const HERMES_INSTANCE_PATHS = ['/api/sessions', '/api/jobs', '/api/model'];

function codeMentions(text: string): string[] {
  return [...text.matchAll(/(?:['"`]|booa\.app)(\/api\/[A-Za-z0-9_\-/]+)/g)]
    .map((m) => m[1].replace(/\/+$/, ''))
    .filter((m) => !m.endsWith('/route') && !HERMES_INSTANCE_PATHS.some((h) => m.startsWith(h)));
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return p === apiDir || e.name === '__tests__' ? [] : sources(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('code only calls API routes that exist', () => {
  it('every /api path in src (outside the routes) is a real route', () => {
    const unknown = sources(join(root, 'src')).flatMap((f) =>
      codeMentions(readFileSync(f, 'utf8')).filter((m) => !known(m)).map((m) => `${relative(root, f)}: ${m}`));
    expect(unknown).toEqual([]);
  });
});

describe('FLOW.md API map lists every route', () => {
  const flow = readFileSync(join(root, 'FLOW.md'), 'utf8');
  const start = flow.indexOf('API MAP (');
  const map = flow.slice(start, flow.indexOf('LEGACY', start));
  const listed = mentions(map);

  it('has the right route count in its title', () => {
    expect(map).toContain(`API MAP (${ROUTES.length} routes)`);
  });

  it('names every route in src/app/api', () => {
    const missing = ROUTES.filter((_, i) => !listed.some((m) => PATTERNS[i].test(m)));
    expect(missing).toEqual([]);
  });
});

describe('docs only point at API routes that exist', () => {
  it('finds the routes', () => {
    expect(ROUTES).toContain('/api/v1/booas/[id]');
  });

  for (const doc of DOCS) {
    it(doc, () => {
      const unknown = mentions(readFileSync(join(root, doc), 'utf8')).filter((m) => !known(m));
      expect(unknown).toEqual([]);
    });
  }
});
