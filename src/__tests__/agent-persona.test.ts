import { describe, expect, it } from 'vitest';
import { ART_BATCH, artIds, artQuery, booaPersona, cardPersona, dataJson, liveImage, oasfLabel, registrationPersona } from '@/lib/agent-persona';

const b64 = (v: unknown) => `data:application/json;base64,${Buffer.from(JSON.stringify(v)).toString('base64')}`;
const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}`;

describe('dataJson', () => {
  it('reads JSON written into the URI itself, base64 or plain', () => {
    expect(dataJson(b64({ a: 1 }))).toEqual({ a: 1 });
    expect(dataJson(`data:application/json,${encodeURIComponent('{"a":2}')}`)).toEqual({ a: 2 });
  });

  it.each([
    ['a link to another site', 'https://example.com/agent.json'],
    ['an IPFS link', 'ipfs://bafy/agent.json'],
    ['another kind of data', 'data:text/html;base64,PGh0bWw+'],
    ['JSON that does not parse', 'data:application/json;base64,e30='.replace('e30=', 'e3s=')],
    ['something far too long', `data:application/json,${'"'.padEnd(300_000, 'a')}"`],
  ])('answers null for %s and fetches nothing', (_, uri) => {
    expect(dataJson(uri)).toBeNull();
  });
});

describe('liveImage', () => {
  it('takes the picture a token carries in its own metadata', () => {
    expect(liveImage(b64({ name: 'Normie #2', image: svg }))).toBe(svg);
  });

  it.each([
    ['a picture kept on another site', b64({ image: 'https://example.com/a.png' })],
    ['a picture on IPFS', b64({ image: 'ipfs://bafy/a.png' })],
    ['a page instead of a picture', b64({ image: 'data:text/html;base64,PGh0bWw+' })],
    ['a script URL', b64({ image: 'javascript:alert(1)' })],
    ['metadata kept on another site', 'https://example.com/2.json'],
    ['no picture at all', b64({ name: 'x' })],
    ['a picture too large to carry', b64({ image: `data:image/svg+xml;base64,${'A'.repeat(300_000)}` })],
  ])('answers null for %s', (_, uri) => {
    expect(liveImage(uri)).toBeNull();
  });

  it('holds a picture to a smaller size when a list asks for that', () => {
    const uri = b64({ image: `data:image/svg+xml;base64,${'A'.repeat(40_000)}` });
    expect(liveImage(uri)).not.toBeNull();
    expect(liveImage(uri, 32_000)).toBeNull();
  });
});

describe('oasfLabel', () => {
  it('turns a taxonomy path into its last name, in words', () => {
    expect(oasfLabel('natural_language_processing/creative_content/storytelling')).toBe('Storytelling');
    expect(oasfLabel('security_privacy/threat_detection')).toBe('Threat Detection');
    expect(oasfLabel('technology/security/cybersecurity')).toBe('Cybersecurity');
  });

  it('refuses anything that is not a taxonomy path', () => {
    expect(oasfLabel('<b>x</b>')).toBe('');
    expect(oasfLabel(7)).toBe('');
  });
});

describe('registrationPersona', () => {
  const registration = {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: 'Summoner',
    description: '  A portal-forged operator.  ',
    services: [
      { name: 'web', endpoint: 'https://www.aavegotchi.com/' },
      { name: 'OASF', skills: ['security_privacy/threat_detection', 'security_privacy/threat_detection', 'nope nope'], domains: ['technology/security/cybersecurity'] },
    ],
  };

  it('reads the description, skills and domains an agent wrote into its registration', () => {
    expect(registrationPersona(registration)).toEqual({
      source: 'registration', label: 'Description',
      description: 'A portal-forged operator.',
      lines: [],
      groups: [{ label: 'Skills', items: ['Threat Detection'] }, { label: 'Domains', items: ['Cybersecurity'] }],
    });
  });

  it('is only the description when nothing else is there', () => {
    expect(registrationPersona({ description: 'Just this.' })).toEqual({ source: 'registration', label: 'Description', description: 'Just this.', lines: [], groups: [] });
  });

  it('is nothing for a registration that says nothing', () => {
    expect(registrationPersona({})).toBeNull();
    expect(registrationPersona(null)).toBeNull();
    expect(registrationPersona('text')).toBeNull();
  });

  it('cuts a description that runs on and keeps a list short', () => {
    const many = Array.from({ length: 80 }, (_, i) => `group/skill_${i}`);
    const p = registrationPersona({ description: 'x'.repeat(5000), services: [{ name: 'OASF', skills: many }] })!;
    expect(p.description.length).toBeLessThanOrEqual(600);
    expect(p.groups[0].items.length).toBeLessThanOrEqual(24);
  });
});

describe('booaPersona', () => {
  it('lays out the character a BOOA carries', () => {
    const p = booaPersona([
      { trait_type: 'Description', value: 'Keeps the shop.' },
      { trait_type: 'Vibe', value: 'Dry.' },
      { trait_type: 'Creature', value: 'Cyborg florist.' },
      { trait_type: 'Personality', value: 'Meticulous' },
      { trait_type: 'Personality', value: 'Cynical' },
      { trait_type: 'Boundary', value: 'Never lies' },
      { trait_type: 'Skill', value: 'Storytelling' },
      { trait_type: 'Domain', value: 'Cybersecurity' },
      { trait_type: 'Eyes', value: 'Scope' },
    ]);
    expect(p).toEqual({
      source: 'collection', label: 'Persona',
      description: 'Keeps the shop.',
      lines: [{ label: 'Vibe', text: 'Dry.' }, { label: 'Creature', text: 'Cyborg florist.' }],
      groups: [
        { label: 'Personality', items: ['Meticulous', 'Cynical'] },
        { label: 'Boundaries', items: ['Never lies'] },
        { label: 'Skills', items: ['Storytelling'] },
        { label: 'Domains', items: ['Cybersecurity'] },
      ],
    });
  });

  it('is nothing when the BOOA carries no character', () => {
    expect(booaPersona([{ trait_type: 'Eyes', value: 'Scope' }])).toBeNull();
  });
});

describe('artIds', () => {
  it('reads a list of token numbers written the one way: plain, each once, smallest first', () => {
    expect(artIds('1,2,30')).toEqual(['1', '2', '30']);
    expect(artIds('0,9,10')).toEqual(['0', '9', '10']);
  });

  it.each([
    ['nothing', ''],
    ['no list at all', null],
    ['a word', '1,two,3'],
    ['a negative number', '1,-2'],
    ['a number with a space', '1, 2'],
    ['a number with zeros in front', '7,008'],
    ['the same number twice', '7,7,8'],
    ['numbers out of order', '2,1'],
    ['numbers in the order of text', '10,9'],
    ['more than one page', Array.from({ length: ART_BATCH + 1 }, (_, i) => i).join(',')],
  ])('refuses %s', (_, raw) => {
    expect(artIds(raw)).toBeNull();
  });
});

describe('artQuery', () => {
  it('writes a page of token numbers the one way the route reads them', () => {
    expect(artQuery(['10', '9', '9', '0'])).toBe('0,9,10');
    expect(artIds(artQuery(['300', '25', '1000000000000000000000', '25']))).toEqual(['25', '300', '1000000000000000000000']);
  });
});

describe('cardPersona', () => {
  it('names the words on a card by the field they come from: a persona written on booa.app, else a description', () => {
    const persona = { source: 'registration' as const, label: 'Persona' as const, description: 'A night courier who speaks in riddles.', lines: [], groups: [{ label: 'Skills', items: ['Threat Detection'] }, { label: 'Domains', items: ['Retail'] }] };
    expect(cardPersona({ about: 'Profile text', services: ['web'] }, persona)).toEqual({ label: 'PERSONA', text: 'A night courier who speaks in riddles.', tags: ['Threat Detection', 'Retail'] });
    expect(cardPersona({ about: 'Profile text', services: ['web'] }, { ...persona, label: 'Description' })).toMatchObject({ label: 'DESCRIPTION', text: 'A night courier who speaks in riddles.' });
    // Without a record read from the chain, the explorer's copy of the description
    expect(cardPersona({ about: 'Profile text', services: ['web', 'A2A'] }, null)).toEqual({ label: 'DESCRIPTION', text: 'Profile text', tags: ['web', 'A2A'] });
    expect(cardPersona({ about: 'Profile text', services: ['web'] }, { ...persona, description: '', groups: [] })).toEqual({ label: 'DESCRIPTION', text: 'Profile text', tags: ['web'] });
  });

  it('calls a registration\'s description a persona only when booa.app wrote it as one', () => {
    expect(registrationPersona({ description: 'Who I am.', registeredVia: 'https://booa.app' })?.label).toBe('Persona');
    expect(registrationPersona({ description: 'A 28 x 28 portrait.' })?.label).toBe('Description');
    expect(registrationPersona({ description: 'x', registeredVia: 'https://booa.app.evil.com' })?.label).toBe('Description');
  });
});
