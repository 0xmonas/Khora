import { describe, it, expect } from 'vitest';
import { agentsUrl, timeAgo, orderFor, toCollections, allCollectionRows, boundPage, collectionStats, fullBanner, toCollectionInfo, cardGradient, toUnbound, tokenUrl, inkOn, numberColour, pickBackground, pictureColours, wash, sortCollections, cardLinks, cardParams, explorerAddress, cardPath, cardRefOn, cardRefOfOrigin, cardService, collectionFromPath, collectionFromQuery, collectionLogo, collectionPath, orderPicked, sortCards, collectionsUrl, hitsToCards, tokensToPage, tokensUrl, ownName, pageOfCards, pickAccent, pickAccents, safeImage, toCard } from '@/lib/agent-cards';

const NORMIE = {
  chain: 'mainnet', boundAddress: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '5957', agentId: '57290',
  subjectLabel: 'Normie #5957', agentName: 'Normie #5957 - Dinor', contractName: 'Normies',
  image: '/pic/abc.webp', currentControllerHolder: '0xbc820aa15ac023898048d2088ab5269f295ce384', agentWallet: null,
  card: { description: 'The face that stares back.', services: [{ name: 'web', endpoint: 'https://x' }, { name: 'A2A', endpoint: 'javascript:alert(1)' }] },
  reputation: { stars: 4 }, ubid: '0x' + 'ab'.repeat(32),
};

describe('agent cards', () => {
  it('finds the card of a freshly bound NFT on the three chains Agent Cards reads', () => {
    expect(cardRefOn(1, '0xBC48fD45aAaf6549293056606397D351a100b222', '398')).toEqual({ chain: 'mainnet', contract: '0xbc48fd45aaaf6549293056606397d351a100b222', tokenId: '398' });
    expect(cardRefOn(8453, '0x9eb6E2025B64f340691e424b7fe7022fFDE12438', '7')?.chain).toBe('base');
    expect(cardRefOn(4663, '0x9eb6E2025B64f340691e424b7fe7022fFDE12438', '7')?.chain).toBe('robinhood');
    expect(cardRefOn(11155111, '0x9eb6E2025B64f340691e424b7fe7022fFDE12438', '7')).toBeNull();
    expect(cardRefOn(1, 'not-an-address', '7')).toBeNull();
  });

  it('finds the card of an updated agent from the origin its registration keeps', () => {
    expect(cardRefOfOrigin({ contract: 'eip155:8453:0x9eb6E2025B64f340691e424b7fe7022fFDE12438', tokenId: 7 })).toEqual({ chain: 'base', contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '7' });
    expect(cardRefOfOrigin({ contract: '0x9eb6E2025B64f340691e424b7fe7022fFDE12438', tokenId: '7' })).toBeNull();
    expect(cardRefOfOrigin(null)).toBeNull();
  });

  it('points the web service of a registration at its Agent Card on booa.app', () => {
    expect(cardService({ chain: 'base', contract: '0xabc', tokenId: '7' })).toEqual({ name: 'web', endpoint: 'https://booa.app/agent-cards/base/0xabc/7', version: '1' });
  });

  it('shows the agent own name only when it differs from the token name', () => {
    expect(ownName('Normie #5957', 'Normie #5957 - Dinor')).toBe('Dinor');
    expect(ownName('BOOA #398', 'BOOA #398')).toBeNull();
    expect(ownName('BOOA #398', '')).toBeNull();
    expect(ownName('HUGUNPRL', 'Token #783')).toBeNull();
    expect(ownName('Dark Agents #4265', 'Dark Agent #4265')).toBeNull();
    expect(ownName('HUGUNPRL', 'Hugo')).toBe('Hugo');
    // a name the token's own label already carries is not shown twice
    expect(ownName('#22470 - Summoner', 'Summoner')).toBeNull();
    expect(ownName('Dark Agents #7587', 'Dark Agent 7587')).toBeNull();
    expect(toCard({ ...NORMIE, agentName: 'Normies' })?.ownName).toBeNull();
  });

  it('keeps only pictures a card may show', () => {
    expect(safeImage('/pic/abc.webp')).toBe('https://adapterscan.com/pic/abc.webp');
    expect(safeImage('https://cdn.example/x.png')).toBe('https://cdn.example/x.png');
    expect(safeImage('data:image/svg+xml;base64,AAAA')).toBe('data:image/svg+xml;base64,AAAA');
    expect(safeImage('javascript:alert(1)')).toBeNull();
    expect(safeImage('http://plain.example/x.png')).toBeNull();
    expect(safeImage('data:text/html,<script>')).toBeNull();
    expect(safeImage(null)).toBeNull();
  });

  it('turns a registered profile into a card', () => {
    expect(toCard(NORMIE)).toEqual({
      chain: 'mainnet', contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '5957', agentId: 57290,
      tokenName: 'Normie #5957', ownName: 'Dinor', collection: 'Normies', image: 'https://adapterscan.com/pic/abc.webp',
      about: 'The face that stares back.', services: ['web', 'A2A'], stars: 4,
      holder: '0xbc820aa15ac023898048d2088ab5269f295ce384', agentWallet: null, operatingWallet: null, ubid: '0x' + 'ab'.repeat(32), boundAt: null,
    });
  });

  it('keeps the agent wallet on the ERC-8004 record apart from the operating wallet the explorer names', () => {
    const card = toCard({ ...NORMIE, registry: { agentWallet: '0x78DB3B4D750CB0BBC7F730F907EA6FAEB45CE8E7' }, agentWallet: '0x509eb8e9c8f3adf5b184a4afac5c5daf8117c749', flags: { walletUnverified: true } })!;
    expect(card.agentWallet).toBe('0x78db3b4d750cb0bbc7f730f907ea6faeb45ce8e7');
    expect(card.operatingWallet).toEqual({ address: '0x509eb8e9c8f3adf5b184a4afac5c5daf8117c749', verified: false });
    expect(toCard({ ...NORMIE, agentWallet: '0x509eb8e9c8f3adf5b184a4afac5c5daf8117c749', flags: { walletUnverified: false } })!.operatingWallet?.verified).toBe(true);
    expect(toCard({ ...NORMIE, registry: { agentWallet: 'nope' }, agentWallet: 7 })).toMatchObject({ agentWallet: null, operatingWallet: null });
    // A row that does not say whether the wallet points back is not taken as verified
    expect(toCard({ ...NORMIE, agentWallet: '0x509eb8e9c8f3adf5b184a4afac5c5daf8117c749' })!.operatingWallet?.verified).toBeNull();
  });

  it('makes no card for a profile that is not a registered agent, or is malformed', () => {
    expect(toCard({ ...NORMIE, agentId: null })).toBeNull();
    expect(toCard({ ...NORMIE, chain: 'polygon' })).toBeNull();
    expect(toCard({ ...NORMIE, boundAddress: 'nope' })).toBeNull();
    expect(toCard(null)).toBeNull();
    expect(toCard('x')).toBeNull();
  });

  it('reads search hits and skips what is not an agent', () => {
    const cards = hitsToCards({ hits: [{ kind: 'identity', identity: NORMIE }, { kind: 'address', address: '0x1' }, { kind: 'identity', identity: { ...NORMIE, agentId: null } }] });
    expect(cards.map((c) => c.tokenId)).toEqual(['5957']);
    expect(hitsToCards({})).toEqual([]);
    expect(hitsToCards(null)).toEqual([]);
  });

  it('accepts only a known chain, a contract address and a numeric token in a card address', () => {
    expect(cardParams('mainnet', '0x9Eb6E2025B64f340691e424b7fe7022fFDE12438', '5957')).toEqual({ chain: 'mainnet', contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '5957' });
    expect(cardParams('polygon', '0x9Eb6E2025B64f340691e424b7fe7022fFDE12438', '1')).toBeNull();
    expect(cardParams('mainnet', '0x123', '1')).toBeNull();
    expect(cardParams('mainnet', '0x9Eb6E2025B64f340691e424b7fe7022fFDE12438', '1e3')).toBeNull();
    expect(cardParams('mainnet', '0x9Eb6E2025B64f340691e424b7fe7022fFDE12438', '9'.repeat(80))).toBeNull();
    expect(cardPath({ chain: 'base', contract: '0xabc', tokenId: '7' })).toBe('/agent-cards/base/0xabc/7');
  });

  it('takes a card colour from the picture: the strongest colour, never grey, dark enough for white text', () => {
    const px = (list: [number, number, number, number][]) => list.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255])).flat();
    const brick = pickAccent(px([[0, 0, 0, 300], [159, 78, 68, 60], [106, 191, 198, 20], [137, 137, 137, 80]]))!;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(brick.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g + 40);
    expect(r).toBeGreaterThan(b + 40);
    expect(pickAccent(px([[0, 0, 0, 100], [200, 200, 200, 100], [255, 255, 255, 50]]))).toBeNull();
    const yellow = pickAccent(px([[255, 236, 39, 100]]))!;
    const max = Math.max(...[1, 3, 5].map((i) => parseInt(yellow.slice(i, i + 2), 16)));
    expect(max).toBeLessThan(200);
    expect(pickAccent([])).toBeNull();
  });

  it('reads a page of agents with the collection total', () => {
    expect(pageOfCards({ items: [NORMIE, { ...NORMIE, agentId: null }], total: 60 })).toEqual({ cards: [toCard(NORMIE)], total: 60 });
    expect(pageOfCards({ items: [NORMIE] })).toEqual({ cards: [toCard(NORMIE)], total: 1 });
    expect(pageOfCards(null)).toEqual({ cards: [], total: 0 });
    expect(pictureColours([], 0)).toEqual({ accents: [], background: null, bright: null });
  });

  it('links a card back to its collection and opens that collection from the link', () => {
    // A collection has its own address, the card's address without the token
    expect(collectionPath({ chain: 'mainnet', contract: '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b' })).toBe('/agent-cards/mainnet/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b');
    expect(collectionFromPath('/agent-cards/mainnet/0xFB76734BA3FF2F336894A263FE80FB43E4A6101B')).toEqual({ chain: 'mainnet', contract: '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b' });
    expect(collectionFromPath('/agent-cards')).toBeNull();
    expect(collectionFromPath('/agent-cards/mainnet/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b/7')).toBeNull();
    expect(collectionFromPath('/agent-cards/polygon/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b')).toBeNull();
    // The older address with a query still opens it
    expect(collectionFromQuery('chain=mainnet&collection=0xfb76734ba3ff2f336894a263fe80fb43e4a6101b&name=Dark+Agents')).toEqual({ chain: 'mainnet', contract: '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b', name: 'Dark Agents', image: null, agents: 0 });
    expect(collectionFromQuery('chain=polygon&collection=0xfb76734ba3ff2f336894a263fe80fb43e4a6101b')).toBeNull();
    expect(collectionFromQuery('chain=mainnet&collection=nope')).toBeNull();
    expect(collectionFromQuery('')).toBeNull();
  });

  it('reads a collection page from the token list, in the order asked for', () => {
    const json = { total: 62, items: [{ tokenId: '5957', identity: NORMIE }, { tokenId: '1', identity: null }, { tokenId: '2', identity: { ...NORMIE, agentId: null } }] };
    // `read` counts every row of the page, so the next page starts after the rows that were not agents too
    expect(tokensToPage(json)).toEqual({ cards: [toCard(NORMIE)], total: 62, read: 3 });
    expect(tokensToPage({})).toEqual({ cards: [], total: 0, read: 0 });
    const c = { chain: 'mainnet' as const, contract: '0xfb76734ba3ff2f336894a263fe80fb43e4a6101b' };
    expect(tokensUrl(c, 'stars', 48)).toBe('https://adapterscan.com/api/collection/0xfb76734ba3ff2f336894a263fe80fb43e4a6101b/tokens?chain=mainnet&bound=yes&limit=48&offset=48&sort=stars');
    expect(tokensUrl(c, 'token', 0)).not.toContain('sort=');
    // the list arrives with the collection bound to most recently first
    expect(collectionsUrl()).toBe('https://adapterscan.com/api/collections?limit=200&sort=newest&offset=0');
  });

  it('reads every collection, page after page, since the explorer sends 200 at most', async () => {
    const rows = Array.from({ length: 209 }, (_, i) => ({ chain: 'base', address: `0x${String(i).padStart(40, '0')}` }));
    const asked: string[] = [];
    const get = async (url: string) => {
      asked.push(url);
      const offset = Number(new URL(url).searchParams.get('offset'));
      return { total: 209, items: rows.slice(offset, offset + 200) };
    };
    expect(await allCollectionRows(get)).toEqual(rows);
    expect(asked).toEqual([collectionsUrl(0), collectionsUrl(200)]);
    // A page that does not come stops the reading with what arrived
    expect(await allCollectionRows(async (url) => (url.endsWith('offset=0') ? { total: 209, items: rows.slice(0, 200) } : null))).toHaveLength(200);
    expect(await allCollectionRows(async () => null)).toEqual([]);
  });

  it('keeps a collection once when the list moves between two pages', async () => {
    // A binding between the two reads pushes row 199 onto the second page as well
    const page = (offset: number) => (offset === 0
      ? Array.from({ length: 200 }, (_, i) => ({ chain: 'base', address: `0x${String(i).padStart(40, '0')}` }))
      : [{ chain: 'base', address: `0x${String(199).padStart(40, '0')}` }, { chain: 'mainnet', address: `0x${'a'.repeat(40)}` }]);
    const rows = await allCollectionRows(async (url) => ({ total: 201, items: page(Number(new URL(url).searchParams.get('offset'))) }));
    expect(rows).toHaveLength(201);
  });

  it('links a card to where each fact can be checked', () => {
    const card = toCard(NORMIE)!;
    expect(cardLinks(card)).toEqual({
      collection: 'https://adapterscan.com/collection/mainnet/0x9eb6e2025b64f340691e424b7fe7022ffde12438',
      profile: 'https://adapterscan.com/identity/0x' + 'ab'.repeat(32),
      opensea: 'https://opensea.io/item/ethereum/0x9eb6e2025b64f340691e424b7fe7022ffde12438/5957',
      token: 'https://etherscan.io/nft/0x9eb6e2025b64f340691e424b7fe7022ffde12438/5957',
      holder: 'https://etherscan.io/address/0xbc820aa15ac023898048d2088ab5269f295ce384',
    });
    expect(explorerAddress('base', '0x78db3b4d750cb0bbc7f730f907ea6faeb45ce8e7')).toBe('https://basescan.org/address/0x78db3b4d750cb0bbc7f730f907ea6faeb45ce8e7');
    // OpenSea lists Robinhood Chain too; no link for what the card does not have
    const other = cardLinks({ ...card, chain: 'robinhood', holder: null, ubid: null });
    expect(other.opensea).toBe('https://opensea.io/item/robinhood/0x9eb6e2025b64f340691e424b7fe7022ffde12438/5957');
    expect(other.holder).toBeNull();
    expect(other.profile).toBeNull();
    expect(other.token).toBe('https://robinhoodchain.blockscout.com/token/0x9eb6e2025b64f340691e424b7fe7022ffde12438/instance/5957');
    expect(toCard({ ...NORMIE, ubid: 'javascript:1' })?.ubid).toBeNull();
  });

  it('takes up to two colours that differ for a gradient, and one when the picture has one', () => {
    const px = (list: [number, number, number, number][]) => list.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255])).flat();
    const two = pickAccents(px([[0, 0, 0, 300], [159, 78, 68, 60], [150, 80, 70, 50], [106, 191, 198, 20]]));
    expect(two).toHaveLength(2);
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    // brick first, then the teal: the near-brick is not taken as a second colour
    expect(channel(two[0], 0)).toBeGreaterThan(channel(two[0], 2));
    expect(channel(two[1], 2)).toBeGreaterThan(channel(two[1], 0));
    expect(pickAccents(px([[0, 0, 0, 100], [20, 60, 200, 80]]))).toHaveLength(1);
    expect(pickAccents(px([[0, 0, 0, 100], [200, 200, 200, 80]]))).toEqual([]);
    expect(pickAccent(px([[0, 0, 0, 100], [20, 60, 200, 80]]))).toBe(pickAccents(px([[0, 0, 0, 100], [20, 60, 200, 80]]))[0]);
  });

  it('orders collections by when their first NFT was bound, undated ones last', () => {
    const c = (name: string, agents: number) => ({ chain: 'mainnet' as const, contract: `0x${name}`, name, image: null, agents });
    const list = [c('big', 900), c('old', 5), c('new', 50), c('undated', 70)];
    const first = { 'mainnet:0xold': 100, 'mainnet:0xnew': 300, 'mainnet:0xbig': 200 };
    expect(sortCollections(list, 'newest', first).map((x) => x.name)).toEqual(['new', 'big', 'old', 'undated']);
    expect(sortCollections(list, 'oldest', first).map((x) => x.name)).toEqual(['old', 'big', 'new', 'undated']);
    expect(sortCollections(list, 'agents', first).map((x) => x.name)).toEqual(['big', 'undated', 'new', 'old']);
    expect(sortCollections(list, 'recent', first).map((x) => x.name)).toEqual(['big', 'old', 'new', 'undated']);
    expect(list.map((x) => x.name)).toEqual(['big', 'old', 'new', 'undated']);
  });

  it('pages a collection by when its agents were bound, newest or oldest first', () => {
    const c = { chain: 'mainnet' as const, contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438' };
    // The explorer lists the newest first, so newest pages from the start
    expect(boundPage(c, 'newest', 48, 100)).toEqual({ url: agentsUrl(c, undefined, 48), take: 48 });
    // and oldest pages from the end, taking only the rows not shown yet
    expect(boundPage(c, 'oldest', 0, 100)).toEqual({ url: agentsUrl(c, undefined, 52), take: 48 });
    expect(boundPage(c, 'oldest', 96, 100)).toEqual({ url: agentsUrl(c, undefined, 0), take: 4 });
  });

  it('reads a collection whose token list the explorer does not keep from its agent records', () => {
    const [kitties, normies] = toCollections({ items: [
      { chain: 'mainnet', address: '0x06012c8cf97bead5deae237070f9587f8e7a266d', name: 'CryptoKitties', registered: 7, listing: { state: 'toobig', tokens: 0 } },
      { chain: 'mainnet', address: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', name: 'Normies', registered: 3249, listing: { state: 'listed', tokens: 10000 } },
    ] });
    expect(kitties.noTokenList).toBe(true);
    expect(normies.noTokenList).toBeUndefined();
    // Token number, stars and name come from the token list, so without one the agents come newest first
    expect(orderFor(kitties, 'token')).toBe('newest');
    expect(orderFor(kitties, 'stars')).toBe('newest');
    expect(orderFor(kitties, 'oldest')).toBe('oldest');
    expect(orderFor(normies, 'stars')).toBe('stars');
  });

  it('says how long ago something happened, in the largest whole unit', () => {
    const now = 1_800_000_000;
    expect(timeAgo(now - 20, now)).toBe('now');
    expect(timeAgo(now - 119, now)).toBe('1m');
    expect(timeAgo(now - 3 * 3600, now)).toBe('3h');
    expect(timeAgo(now - 2 * 86_400 - 5, now)).toBe('2d');
    // A clock that runs a little behind the chain is not the future
    expect(timeAgo(now + 30, now)).toBe('now');
  });

  it('keeps the day an agent was bound to its NFT', () => {
    expect(toCard({ ...NORMIE, created: { timestamp: 1797693707 } })?.boundAt).toBe(1797693707);
    expect(toCard({ ...NORMIE, created: { timestamp: 'soon' } })?.boundAt).toBeNull();
    expect(toCard(NORMIE)?.boundAt).toBeNull();
  });

  it('shows a collection the logo kept in public/collection-logos, else the picture it is given', () => {
    expect(collectionLogo({ chain: 'mainnet', contract: '0xbc48fd45aaaf6549293056606397d351a100b222' }, 'https://x/y.png')).toBe('/collection-logos/mainnet-0xbc48fd45aaaf6549293056606397d351a100b222.webp');
    expect(collectionLogo({ chain: 'base', contract: '0x0000000000000000000000000000000000000001' }, 'https://x/y.png')).toBe('https://x/y.png');
    expect(collectionLogo({ chain: 'base', contract: '0x0000000000000000000000000000000000000001' }, null)).toBeNull();
  });

  it('reads a collection from OpenSea: safe links and a real date', () => {
    const detail = {
      collection: 'normies', banner_image_url: 'https://i2c.seadn.io/collection/normies/hero.png', created_date: '2026-02-18',
      twitter_username: 'normiesART', project_url: 'https://normies.art', discord_url: 'javascript:alert(1)', image_url: 'https://i2c.seadn.io/collection/normies/logo.png',
    };
    expect(toCollectionInfo(detail)).toEqual({
      slug: 'normies', banner: 'https://i2c.seadn.io/collection/normies/hero.png', logo: 'https://i2c.seadn.io/collection/normies/logo.png', created: Date.UTC(2026, 1, 18) / 1000,
      links: { opensea: 'https://opensea.io/collection/normies', x: 'https://x.com/normiesART', web: 'https://normies.art', discord: null },
    });
    // Someone else's text: anything that is not what it should be is left out
    const odd = toCollectionInfo({ ...detail, twitter_username: 'a b/../x', created_date: 'yesterday', banner_image_url: 'http://x' })!;
    expect(odd.links.x).toBeNull();
    expect(odd.created).toBeNull();
    expect(odd.banner).toBeNull();
    expect(toCollectionInfo({ collection: 'normies', image_url: 'http://x' })?.logo).toBeNull();
    expect(toCollectionInfo({ collection: '../admin' })).toBeNull();
    // OpenSea's picture server is asked for the whole banner; a broken address shows none
    expect(fullBanner('https://i2c.seadn.io/collection/normies/hero.png')).toBe('https://i2c.seadn.io/collection/normies/hero.png?w=2048');
    expect(fullBanner('https://example.com/b.png')).toBe('https://example.com/b.png');
    expect(fullBanner('https://[broken')).toBeNull();
  });

  it('counts collections, agents, chains and the collections first bound this week', () => {
    const now = 1_800_000_000;
    const list = [
      { chain: 'mainnet' as const, contract: '0x1', name: 'a', image: null, agents: 10 },
      { chain: 'base' as const, contract: '0x2', name: 'b', image: null, agents: 5 },
      { chain: 'base' as const, contract: '0x3', name: 'c', image: null, agents: 1 },
    ];
    const first = { 'mainnet:0x1': now - 86_400, 'base:0x2': now - 30 * 86_400, 'base:0x3': now - 40 * 86_400 };
    expect(collectionStats(list, first, now)).toEqual({ collections: 3, agents: 16, chains: 2, thisWeek: 1, weekComplete: true });
    // While a collection's first-agent day is not read yet, the week is counted from the days read so far
    const { 'base:0x3': _, ...partial } = first;
    expect(collectionStats(list, partial, now)).toMatchObject({ thisWeek: 1, weekComplete: false });
  });

  it('always makes a soft two-colour gradient: toward the second colour, a shade of one colour, or greys', () => {
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [a, b] = cardGradient(['#a05050', '#208090']);
    expect(a).toBe('#a05050');
    // only part of the way to the second colour, so the change is felt rather than seen
    expect(rgb(b)[0]).toBeGreaterThan(0x20 + 40);
    expect(rgb(b)[0]).toBeLessThan(0xa0);
    const [c, d] = cardGradient(['#2040c0']);
    expect(c).toBe('#2040c0');
    expect(rgb(d)[2]).toBeLessThan(0xc0);
    expect(rgb(d)[2]).toBeGreaterThan(0x60);
    const mono = cardGradient([]);
    expect(mono[0]).not.toBe(mono[1]);
    for (const hex of mono) { const [r, g, bl] = rgb(hex); expect(Math.max(r, g, bl) - Math.min(r, g, bl)).toBeLessThan(12); }
  });

  it('prefers the most vivid colour over a duller one that covers more', () => {
    const px = (list: [number, number, number, number][]) => list.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255])).flat();
    const first = pickAccents(px([[0, 0, 0, 400], [150, 100, 80, 300], [20, 90, 230, 90]]))[0];
    const [r, , b] = [1, 3, 5].map((i) => parseInt(first.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r + 60);
  });

  it('reads the background of a picture from its edge, not from what fills the middle', () => {
    const size = 6;
    const img: number[] = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      // one stray pixel on the edge does not change the answer
      img.push(...(x === 2 && y === 0 ? [255, 255, 255, 255] : edge ? [227, 229, 228, 255] : [200, 30, 30, 255]));
    }
    expect(pickBackground(img, size)).toBe('#e3e5e4');
    expect(pickBackground(img.map((v, i) => (i % 4 === 3 ? 0 : v)), size)).toBeNull();
    expect(pickBackground([], 0)).toBeNull();
  });

  it('picks the text colour that can be read on a background', () => {
    expect(inkOn('#e3e5e4')).toBe('dark');
    expect(inkOn('#000000')).toBe('light');
    expect(inkOn('#0a1a4a')).toBe('light');
    expect(inkOn('#f5b800')).toBe('dark');
    expect(inkOn(null)).toBe('light');
  });

  it('washes one colour into another and out to nothing with no step anywhere', () => {
    const css = wash('#a05050', '#208090', 0.5, 80);
    expect(css.startsWith('linear-gradient(90deg, rgba(160, 80, 80, 0.5) 0%')).toBe(true);
    expect(css.endsWith(', rgba(32, 128, 144, 0) 80%)')).toBe(true);
    // where each stop falls can be given by the caller, to end a wash at an exact place
    expect(wash('#a05050', '#208090', 1, (t) => `calc(100% - ${(1 - t) * 900}px)`).endsWith(', rgba(32, 128, 144, 0) calc(100% - 0px))')).toBe(true);
    const alphas = [...css.matchAll(/, ([\d.]+)\) [\d.]+%/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBeGreaterThanOrEqual(9);
    // strength only ever falls, and it leaves and arrives gently: the first and last steps are the smallest
    const steps = alphas.slice(1).map((a, i) => alphas[i] - a);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(steps[0]).toBeLessThan(Math.max(...steps) / 2);
    expect(steps.at(-1)!).toBeLessThan(Math.max(...steps) / 2);
  });

  it('never takes the picture background as the card colour: the vivid colour on top of it wins', () => {
    // a purple field with a pink and cyan figure, like a BOOA on a coloured background
    const size = 12;
    const img: number[] = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const inFigure = x >= 4 && x <= 9 && y >= 3;
      img.push(...(!inFigure ? [80, 69, 155, 255] : (x + y) % 3 ? [255, 119, 168, 255] : [60, 210, 220, 255]));
    }
    const { accents, background, bright } = pictureColours(img, size);
    // the big score takes the colour at full strength; the bands take it toned down for white text
    expect(bright).toBe('#ff77aa');
    expect(background).toBe('#50459b');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(accents[0].slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(b);
    expect(r).toBeGreaterThan(g + 40);
    // and no second colour is the background either
    for (const hex of accents) expect(hex).not.toMatch(/^#(4|5)\d4\d9|^#50459b/);
    // a picture that is only its background keeps no colour at all rather than that one
    expect(pictureColours(Array.from({ length: size * size }, () => [80, 69, 155, 255]).flat(), size).accents).toEqual([]);
  });

  it('keeps the big score readable on whatever is behind it', () => {
    const contrast = (a: string, b: string) => {
      const lum = (hex: string) => { const [r, g, bl] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    expect(numberColour('#a25f5f', '#000000')).toBe('#a25f5f');
    expect(numberColour('#6f7472', '#e3e5e4')).toBe('#6f7472');
    // the grey of a colourless picture on that picture's grey background (Normie #1) is among them
    for (const [accent, ground] of [['#50459b', '#50459b'], ['#111111', '#0a0a0a'], ['#e0e0e0', '#e3e5e4'], ['#52e0a0', '#52ffa9'], ['#6f7472', '#48494b']]) {
      expect(contrast(numberColour(accent, ground), ground), `${accent} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    expect(numberColour('#a25f5f', null)).toBe('#a25f5f');
  });

  it('lets a colour that covers clearly more of the picture lead over a slightly more saturated one', () => {
    // BOOA #164 as it is: a purple field, 692 pink pixels, 373 cyan ones
    const px = (list: [number, number, number, number][]) => list.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255])).flat();
    const { bright } = pictureColours([...px([[64, 53, 120, 64]]), ...px([[64, 53, 120, 1693], [255, 150, 191, 692], [108, 240, 211, 373], [128, 128, 128, 268]])], 64);
    expect(bright).toBe('#ff99bb');
  });

  it('reads an NFT that exists but has no agent, and nothing for one that is missing or already an agent', () => {
    const ref = { chain: 'mainnet' as const, contract: '0x9eb6e2025b64f340691e424b7fe7022ffde12438', tokenId: '4' };
    expect(tokenUrl(ref)).toBe('https://adapterscan.com/api/collection/0x9eb6e2025b64f340691e424b7fe7022ffde12438/tokens?chain=mainnet&q=4&limit=10');
    const row = { tokenId: '4', name: 'Normie #4', image: '/pic/x.webp', holder: '0xD50D9FEA00000000000000000000000000000000', identity: null };
    expect(toUnbound({ items: [{ ...row, tokenId: '40' }, row] }, ref)).toEqual({ tokenName: 'Normie #4', image: 'https://adapterscan.com/pic/x.webp', holder: '0xd50d9fea00000000000000000000000000000000' });
    // no name or picture known: the number stands in, and a picture that may not be shown is dropped
    expect(toUnbound({ items: [{ tokenId: '4', name: null, image: 'javascript:1', holder: null, identity: null }] }, ref)).toEqual({ tokenName: '#4', image: null, holder: null });
    expect(toUnbound({ items: [{ ...row, identity: { agentId: '7' } }] }, ref)).toBeNull();
    expect(toUnbound({ items: [{ ...row, tokenId: '40' }] }, ref)).toBeNull();
    expect(toUnbound({ error: 'no identities are bound' }, ref)).toBeNull();
    expect(toUnbound(null, ref)).toBeNull();
  });

  it('orders a filtered list of agents the way the sort asks', () => {
    const listed = [{ tokenId: '30' }, { tokenId: '4' }, { tokenId: '200' }];
    expect(orderPicked(['30', '4', '200'], 'price')).toEqual(['30', '4', '200']);
    expect(orderPicked(['30', '4', '200'], 'price-desc')).toEqual(['200', '4', '30']);
    expect(orderPicked(listed.map((l) => l.tokenId), 'token')).toEqual(['4', '30', '200']);
    const card = (tokenId: string, stars: number, tokenName: string, boundAt: number | null) => ({ ...toCard(NORMIE)!, ownName: null, tokenId, stars, tokenName, boundAt });
    const cards = [card('1', 2, 'Normie #1', 300), card('2', 9, 'Alpha', 100), card('3', 5, 'Zeta', null)];
    expect(sortCards(cards, 'stars').map((c) => c.tokenId)).toEqual(['2', '3', '1']);
    expect(sortCards(cards, 'name').map((c) => c.tokenId)).toEqual(['2', '1', '3']);
    expect(sortCards(cards, 'newest').map((c) => c.tokenId)).toEqual(['1', '2', '3']);
    expect(sortCards(cards, 'oldest').map((c) => c.tokenId)).toEqual(['2', '1', '3']);
  });
});
