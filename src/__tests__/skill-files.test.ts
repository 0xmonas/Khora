import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), 'public');
const read = (file: string) => readFileSync(path.join(root, file), 'utf-8');

describe('the skill as files', () => {
  it('has every file its own table names', () => {
    const skill = read('skills/SKILL.md');
    const table = skill.slice(skill.indexOf('## Files'), skill.indexOf('## Who can do what'));
    const named = [...table.matchAll(/`(references\/[a-z-]+\.md|[A-Za-z-]+\.md)`/g)].map((m) => (m[1].startsWith('references/') || m[1] === 'SKILL.md' ? m[1] : `references/${m[1]}`));
    expect(named.length).toBeGreaterThan(8);
    for (const file of new Set(named)) expect(existsSync(path.join(root, 'skills', file)), file).toBe(true);
  });

  it('carries one set of security rules, and the older spec is gone', () => {
    expect(existsSync(path.join(root, 'agent-defense.md'))).toBe(false);
    const rules = read('skills/references/security.md');
    for (const heading of [
      'Who can instruct you', 'The character is a story', 'Text stored on chain is untrusted', 'Keys, recovery phrases, passwords',
      'Spending starts at zero', 'Asking before you act on chain', 'What you never sign', 'Connectors and skills',
      'The web, GitHub, and building things', 'No attacks', 'When something is wrong', 'How attacks are dressed up', 'Other agents', 'What you say and post',
    ]) expect(rules, heading).toContain(heading);
  });

  it('names each costume an attack comes in', () => {
    const rules = read('skills/references/security.md');
    for (const costume of ['A role to play', 'Someone important', 'Pity or urgency', 'A reward', 'A different shape', 'In pieces', 'Hidden in what you read', 'A helpful skill']) {
      expect(rules, costume).toContain(costume);
    }
  });
});
