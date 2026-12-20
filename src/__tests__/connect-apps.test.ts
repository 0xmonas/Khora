import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONNECTOR_URL, GROK_BOT_URL, SKILL_URL, CONNECT_APPS } from '@/lib/connect-apps';
import { DOCS } from '@/app/docs/content';

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');

describe('the connect page', () => {
  it('names the live connector and the skill', () => {
    expect(CONNECTOR_URL).toBe('https://www.booa.app/api/mcp');
    expect(SKILL_URL).toBe('https://www.booa.app/skills/SKILL.md');
  });

  it('gives every app something to click, copy or follow, and the page it comes from', () => {
    expect(new Set(CONNECT_APPS.map((a) => a.name)).size).toBe(CONNECT_APPS.length);
    for (const group of ['bot', 'chat', 'code']) expect(CONNECT_APPS.some((a) => a.group === group)).toBe(true);
    for (const app of CONNECT_APPS) {
      expect(app.name).not.toBe('');
      for (const file of [app.logo.src, app.logo.dark]) if (file) expect(existsSync(join(process.cwd(), 'public/connect-apps', file))).toBe(true);
      expect(Boolean(app.install || app.open || app.command) || (app.steps?.length ?? 0) > 0).toBe(true);
      expect(app.source).toMatch(/^https:\/\//);
      if (app.open) expect(app.open).toMatch(/^https:\/\//);
    }
  });

  it('writes the connector address into every command and every install link', () => {
    for (const app of CONNECT_APPS) if (app.command) expect(app.command).toContain(CONNECTOR_URL);
    const build = CONNECT_APPS.find((a) => a.name === 'Grok Build')?.install ?? '';
    expect(build.startsWith('cursor://anysphere.cursor-deeplink/mcp/install?name=booa&config=')).toBe(true);
    expect(JSON.parse(atob(decodeURIComponent(build.split('config=')[1])))).toEqual({ url: CONNECTOR_URL });
    const code = CONNECT_APPS.find((a) => a.name === 'VS Code')?.install ?? '';
    expect(code.startsWith('vscode:mcp/install?')).toBe(true);
    expect(JSON.parse(decodeURIComponent(code.split('?')[1]))).toEqual({ name: 'booa', type: 'http', url: CONNECTOR_URL });
    const claude = new URL(CONNECT_APPS.find((a) => a.name === 'Claude')?.install ?? 'https://none');
    expect(claude.origin + claude.pathname).toBe('https://claude.ai/customize/connectors');
    expect(Object.fromEntries(claude.searchParams)).toEqual({ modal: 'add-custom-connector', connectorName: 'BOOA', connectorUrl: CONNECTOR_URL });
    expect(GROK_BOT_URL).toBe('https://x.ai/bot/hGpmHOGPN2ZuUOeQcZWAS');
    expect(CONNECT_APPS.find((a) => a.name === 'Grok Bot')).toMatchObject({ group: 'bot', install: GROK_BOT_URL });
    for (const app of CONNECT_APPS) if (app.install) expect(['Grok Bot', 'Claude', 'Grok Build', 'VS Code']).toContain(app.name);
  });

  it('is the one place that holds install steps: the docs link to it', () => {
    const page = DOCS.flatMap((s) => s.pages).find((p) => p.slug === 'connectors');
    expect(page?.content).toContain('(/connect)');
    for (const app of CONNECT_APPS) if (app.command) expect(page?.content).not.toContain(app.command);
  });

  it('is where the home page, llms.txt and the README send people', () => {
    expect(read('src/components/layouts/HeroSection/index.tsx')).toContain('href="/connect"');
    expect(read('public/llms.txt')).toContain('https://www.booa.app/connect');
    expect(read('README.md')).toContain('https://www.booa.app/connect');
  });
});
