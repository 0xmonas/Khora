import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// Mock Redis
const mockRedisStore: Record<string, unknown> = {};
const mockRedis = {
  get: vi.fn((key: string) => mockRedisStore[key] ?? null),
  set: vi.fn((key: string, value: unknown) => { mockRedisStore[key] = value; }),
  keys: vi.fn(() => Object.keys(mockRedisStore)),
  incr: vi.fn(() => 1),
};

vi.mock('@/lib/server/redis', () => ({
  getRedis: () => mockRedis,
}));

vi.mock('@/lib/ratelimit', () => ({
  generalLimiter: { limit: vi.fn(() => ({ success: true, limit: 60, remaining: 59, reset: Date.now() + 60000 })) },
  writeLimiter: { limit: vi.fn(() => ({ success: true, limit: 10, remaining: 9, reset: Date.now() + 60000 })) },
  getIP: vi.fn(() => '127.0.0.1'),
  rateLimitHeaders: vi.fn(() => ({})),
}));

// Mock contract reads — configurable per test
let mockNftOwner: string | null = '0xalice';
let mockTokenURI: string | null = null;

const mockReadContract = vi.fn(async ({ functionName }: { functionName: string }): Promise<unknown> => {
  if (functionName === 'ownerOf') {
    // Determine if this is BOOA NFT or 8004 registry call by args
    // BOOA uses tokenId, 8004 uses agentId — we differentiate by mock context
    return mockNftOwner;
  }
  if (functionName === 'tokenURI') {
    return mockTokenURI;
  }
  if (functionName === 'getSVG') {
    return '<svg></svg>';
  }
  return null;
});

const mockMulticall = vi.fn(async (_req?: unknown): Promise<unknown[]> => []);
const mockReceipt = vi.fn(async (): Promise<unknown> => null);
let mockOwnedAgents: unknown[] = [];
vi.mock('@/lib/server/eight004scan', () => ({ getAgentsByOwner: vi.fn(async () => mockOwnedAgents) }));

vi.mock('viem', async () => {
  const actual = await vi.importActual('viem');
  return {
    ...actual,
    createPublicClient: () => ({
      readContract: mockReadContract,
      multicall: mockMulticall,
      getTransactionReceipt: mockReceipt,
    }),
    http: () => ({}),
    fallback: (transports: unknown[]) => transports[0],
  };
});

vi.mock('viem/chains', () => ({
  mainnet: { id: 1 },
  shape: { id: 360 },
  shapeSepolia: { id: 11011 },
}));

vi.mock('@/lib/contracts/booa-v2', () => ({
  getV2Address: () => '0x7aecA981734d133d3f695937508C48483BA6b654',
  getV2ChainId: () => 360,
  isBooaContract: (a: string) => ['0x7aeca981734d133d3f695937508c48483ba6b654', '0xbc48fd45aaaf6549293056606397d351a100b222'].includes(a?.toLowerCase()),
  BOOA_V2_ABI: [{ name: 'ownerOf', type: 'function', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] }],
}));

vi.mock('@/lib/contracts/identity-registry', () => ({
  getRegistryAddress: () => '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
  IDENTITY_REGISTRY_MAINNET: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
  IDENTITY_REGISTRY_ABI: [
    { name: 'ownerOf', type: 'function', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] },
    { name: 'tokenURI', type: 'function', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'string' }] },
    { type: 'event', name: 'Registered', inputs: [
      { name: 'agentId', type: 'uint256', indexed: true },
      { name: 'agentURI', type: 'string', indexed: false },
      { name: 'owner', type: 'address', indexed: true },
    ] },
  ],
}));

vi.mock('@/lib/contracts/booa', () => ({
  BOOA_NFT_ABI: [{ name: 'getSVG', type: 'function' }],
  isMainnetChain: () => true,
  isTestnetChain: () => false,
}));

// POST ownership gate: only the current BOOA owner may write a token's registry entry.
let mockOwnsBooa = true;
vi.mock('@/lib/server/nft-owner', () => ({
  ownsBooa: vi.fn(async () => mockOwnsBooa),
  getBooaOwner: vi.fn(async () => (mockOwnsBooa ? '0xalice' : null)),
}));

vi.mock('@/utils/helpers/exportFormats', () => ({
  toERC8004: (agent: Record<string, unknown>) => ({
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: agent.name || 'Test',
    description: agent.description || '',
    image: '',
    services: [],
    active: false,
  }),
}));

vi.mock('@/types/agent', () => ({
  CHAIN_CONFIG: {
    shape: { chainId: 360, name: 'Shape', rpcUrls: ['https://rpc.shape.network'] },
    ethereum: { chainId: 1, name: 'Ethereum', rpcUrls: ['https://rpc.ethereum.example'] },
  },
}));

// Set env vars for contract addresses
process.env.NEXT_PUBLIC_BOOA_V2_ADDRESS = '0x7aecA981734d133d3f695937508C48483BA6b654';
process.env.NEXT_PUBLIC_BOOA_NFT_ADDRESS = '0x7aecA981734d133d3f695937508C48483BA6b654';

describe('agent-registry GET: input validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockRedisStore).forEach(key => delete mockRedisStore[key]);
    mockNftOwner = '0xalice';
    mockTokenURI = null;
  });

  it('returns 400 for invalid chainId', async () => {
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/999999/42');
    const res = await GET(req, { params: Promise.resolve({ chainId: '999999', tokenId: '42' }) });
    expect(res.status).toBe(400);
  });

  it('returns 400 for negative tokenId', async () => {
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/-1');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '-1' }) });
    expect(res.status).toBe(400);
  });

  it('returns 404 when no registry and no metadata exist', async () => {
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/42');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    expect(res.status).toBe(404);
  });

  it('remembers a scan that found nothing, so repeat lookups skip the range scan', async () => {
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const call = () => GET(new NextRequest('http://localhost/api/agent-registry/360/42'), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    await call();
    expect(mockMulticall).toHaveBeenCalled();
    mockMulticall.mockClear();
    const res = await call();
    expect(res.status).toBe(404);
    expect(mockMulticall).not.toHaveBeenCalled();
  });
});

describe('agent-registry GET: verified field', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockRedisStore).forEach(key => delete mockRedisStore[key]);
    mockNftOwner = '0xalice';
    mockTokenURI = null;
  });

  // Scenario 1: Alice registered, Alice still owns NFT
  it('returns verified:true when registeredBy matches NFT owner', async () => {
    mockNftOwner = '0xalice';

    mockRedisStore['agent:registry:360:0'] = {
      agentId: 47,
      registeredBy: '0xalice',
      registeredAt: Date.now(),
      txHash: '0xabc',
    };

    // Mock readContract to return appropriate values
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'ownerOf') return '0xalice';
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xalice' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    expect(data.verified).toBe(true);
    expect(data.currentNftOwner).toBe('0xalice');
  });

  // Scenario 2: Alice registered, sold NFT to Bob — orphan
  it('returns verified:false when NFT sold but old registration remains', async () => {
    mockRedisStore['agent:registry:360:0'] = {
      agentId: 47,
      registeredBy: '0xalice',
      registeredAt: Date.now(),
      txHash: '0xabc',
    };

    // NFT now owned by Bob, but 8004 still Alice's
    let ownerCallCount = 0;
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'ownerOf') {
        ownerCallCount++;
        // First call: getNftOwner → Bob owns NFT
        if (ownerCallCount === 1) return '0xbob';
        // Second call: 8004 ownerOf → still Alice
        return '0xalice';
      }
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xalice' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    // originalOwner (Alice) != NFT owner (Bob)
    // current8004Owner (Alice) != NFT owner (Bob)
    // Both checks fail → orphan
    expect(data.verified).toBe(false);
    expect(data.currentNftOwner).toBe('0xbob');
  });

  // Scenario 3: Bob registered, transferred 8004 to agent wallet
  it('returns verified:false when only the self-asserted originalOwner matches', async () => {
    mockRedisStore['agent:registry:360:0'] = {
      agentId: 312,
      registeredBy: '0xbob',
      registeredAt: Date.now(),
      txHash: '0xdef',
    };

    let callCount = 0;
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      callCount++;
      if (functionName === 'ownerOf') {
        // First call: getNftOwner → Bob owns the NFT
        if (callCount === 1) return '0xbob';
        // Second call: 8004 ownerOf → agent_wallet (transferred)
        return '0xagent_wallet';
      }
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xbob' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    // nftOrigin.originalOwner is authored by whoever registered the agent, so matching
    // it proves nothing — only the on-chain 8004 owner or a valid adapter binding does.
    expect(data.verified).toBe(false);
    expect(data.currentNftOwner).toBe('0xbob');
  });

  // Scenario B (recommended): Bob registered via the ownership-gated POST (trusted
  // registrantOwner), then moved the 8004 agent to his agent wallet. Still verified.
  it('returns verified:true via trusted registrantOwner when 8004 moved to agent wallet', async () => {
    mockRedisStore['agent:registry:360:0'] = {
      agentId: 312,
      registeredBy: '0xbob',
      registrantOwner: '0xbob',
      registeredAt: Date.now(),
      txHash: '0xdef',
    };

    let callCount = 0;
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      callCount++;
      if (functionName === 'ownerOf') {
        if (callCount === 1) return '0xbob';          // getNftOwner → Bob owns the BOOA
        return '0xagent_wallet';                        // 8004 ownerOf → moved to agent wallet
      }
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xbob' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    expect(data.verified).toBe(true);
    expect(data.currentNftOwner).toBe('0xbob');
  });

  // registrantOwner must break the moment the NFT is sold — the new owner did not register.
  it('returns verified:false via registrantOwner once the NFT is sold', async () => {
    mockRedisStore['agent:registry:360:0'] = {
      agentId: 312,
      registeredBy: '0xbob',
      registrantOwner: '0xbob',
      registeredAt: Date.now(),
      txHash: '0xdef',
    };

    let callCount = 0;
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      callCount++;
      if (functionName === 'ownerOf') {
        if (callCount === 1) return '0xcarol';         // NFT sold to Carol
        return '0xagent_wallet';                        // 8004 still on Bob's agent wallet
      }
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xbob' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    expect(data.verified).toBe(false);
    expect(data.currentNftOwner).toBe('0xcarol');
  });

  // Scenario 4: Both NFT + 8004 transferred to agent wallet
  it('returns verified:true when current8004Owner matches NFT owner (both transferred)', async () => {
    mockRedisStore['agent:registry:360:0'] = {
      agentId: 312,
      registeredBy: '0xbob',
      registeredAt: Date.now(),
      txHash: '0xdef',
    };

    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'ownerOf') {
        // Both NFT and 8004 owned by agent_wallet
        return '0xagent_wallet';
      }
      if (functionName === 'tokenURI') {
        // originalOwner was Bob (before transfer)
        const data = { nftOrigin: { tokenId: 0, originalOwner: '0xbob' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/0');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '0' }) });
    const data = await res.json();

    // originalOwner (Bob) != NFT owner (agent_wallet)
    // BUT current8004Owner (agent_wallet) == NFT owner (agent_wallet) → verified
    expect(data.verified).toBe(true);
    expect(data.currentNftOwner).toBe('0xagent_wallet');
  });

  it('returns registrations and registeredBy with metadata', async () => {
    mockRedisStore['agent:registry:360:42'] = {
      agentId: 100,
      registeredBy: '0xalice',
      registeredAt: Date.now(),
      txHash: '0xabc',
    };
    mockRedisStore['agent:metadata:360:42'] = {
      name: 'TestAgent',
      description: 'A test',
      creature: 'robot',
      vibe: 'chill',
      emoji: '🤖',
      personality: ['smart'],
      skills: [],
      domains: [],
      services: [],
      _minter: '0xalice',
    };

    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'ownerOf') return '0xalice';
      if (functionName === 'tokenURI') {
        const data = { nftOrigin: { tokenId: 42, originalOwner: '0xalice' } };
        return `data:application/json;base64,${Buffer.from(JSON.stringify(data)).toString('base64')}`;
      }
      if (functionName === 'getSVG') return '<svg></svg>';
      return null;
    });

    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const req = new NextRequest('http://localhost/api/agent-registry/360/42');
    const res = await GET(req, { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    const data = await res.json();

    expect(data.name).toBe('TestAgent');
    expect(data.registrations[0].agentId).toBe(100);
    expect(data.verified).toBe(true);
  });
});

describe('agent-registry POST: ownership gate', () => {
  const VALID_TX = '0x' + 'a'.repeat(64);
  const ADDR = '0x' + '1'.repeat(40);

  function postReq(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest('http://localhost/api/agent-registry/360/42', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  beforeEach(() => {
    mockOwnsBooa = true;
    for (const k of Object.keys(mockRedisStore)) delete mockRedisStore[k];
  });

  it('returns 401 without a verified session', async () => {
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(postReq({ address: ADDR, registryAgentId: 7, txHash: VALID_TX }), {
      params: Promise.resolve({ chainId: '360', tokenId: '42' }),
    });
    expect(res.status).toBe(401);
  });

  it('returns 403 when the signed-in wallet does not own the BOOA (poison defense)', async () => {
    mockOwnsBooa = false;
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(
      postReq({ address: ADDR, registryAgentId: 7, txHash: VALID_TX }, { 'x-siwe-address': ADDR }),
      { params: Promise.resolve({ chainId: '360', tokenId: '42' }) },
    );
    expect(res.status).toBe(403);
    // Nothing was written to the victim's token cache.
    expect(mockRedisStore['agent:registry:360:42']).toBeUndefined();
    expect(mockRedisStore['bridge:registered:360:42']).toBeUndefined();
  });

  it('checks ownership against the SESSION wallet, not the body address', async () => {
    const nftOwner = await import('@/lib/server/nft-owner');
    mockOwnsBooa = false;
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    await POST(
      postReq({ address: ADDR, registryAgentId: 7, txHash: VALID_TX }, { 'x-siwe-address': ADDR }),
      { params: Promise.resolve({ chainId: '360', tokenId: '42' }) },
    );
    expect(nftOwner.ownsBooa).toHaveBeenCalledWith(ADDR, 42, 360);
  });
});

describe('agent-registry: other collections and agents past the scan range', () => {
  const REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';
  const SHAPE_BOOA = 'eip155:360:0x7aecA981734d133d3f695937508C48483BA6b654';
  const OTHER = '0x45025c0000000000000000000000000000000001';
  const WALLET = '0x00000000000000000000000000000000000000a1';
  const VALID_TX = '0x' + 'b'.repeat(64);
  const dataUri = (o: object) => `data:application/json;base64,${Buffer.from(JSON.stringify(o)).toString('base64')}`;

  async function registeredReceipt(agentURI: string, owner: string = WALLET) {
    const { encodeEventTopics, encodeAbiParameters } = await vi.importActual<typeof import('viem')>('viem');
    const { IDENTITY_REGISTRY_ABI } = await import('@/lib/contracts/identity-registry');
    return {
      status: 'success',
      logs: [{
        address: REGISTRY,
        topics: encodeEventTopics({ abi: IDENTITY_REGISTRY_ABI, eventName: 'Registered', args: { agentId: BigInt(7), owner: owner as `0x${string}` } }),
        data: encodeAbiParameters([{ type: 'string' }], [agentURI]),
      }],
    };
  }

  function post(body: object, chainId = 360) {
    return new NextRequest(`http://localhost/api/agent-registry/${chainId}/42`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-siwe-address': WALLET },
      body: JSON.stringify({ address: WALLET, registryAgentId: 7, txHash: VALID_TX, ...body }),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockRedisStore).forEach(key => delete mockRedisStore[key]);
    mockOwnsBooa = true;
    mockNftOwner = '0xalice';
    mockOwnedAgents = [];
    mockMulticall.mockImplementation(async () => []);
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'ownerOf') return mockNftOwner;
      if (functionName === 'tokenURI') return mockTokenURI;
      return null;
    });
  });

  it('does not credit BOOA #42 with another collection\'s #42 found by the scan', async () => {
    mockMulticall.mockImplementationOnce(async () => [
      { status: 'success', result: dataUri({ nftOrigin: { contract: `eip155:360:${OTHER}`, tokenId: 42, originalOwner: '0xalice' } }) },
    ]);
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await GET(new NextRequest('http://localhost/api/agent-registry/360/42'), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    expect(res.status).toBe(404);
  });

  it('finds the holder\'s BOOA agent beyond agentId 3000 through 8004scan, checked on chain', async () => {
    mockOwnedAgents = [
      { chainId: 360, contractAddress: REGISTRY.toLowerCase(), tokenId: '36791', ownerAddress: '0xalice' },
      { chainId: 1, contractAddress: REGISTRY.toLowerCase(), tokenId: '5', ownerAddress: '0xalice' },
    ];
    mockMulticall.mockImplementation(async (req: unknown) => {
      const { contracts } = req as { contracts: { functionName: string; args: bigint[] }[] };
      if (contracts[0]?.functionName !== 'ownerOf') return [];
      expect(contracts.map((c) => Number(c.args[0]))).toEqual([36791, 36791]);
      return [
        { status: 'success', result: '0xALICE' },
        { status: 'success', result: dataUri({ nftOrigin: { contract: SHAPE_BOOA, tokenId: 42, originalOwner: '0xalice' } }) },
      ];
    });
    const { GET } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await GET(new NextRequest('http://localhost/api/agent-registry/360/42'), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.verified).toBe(true);
    expect(JSON.stringify(data.registrations)).toContain('36791');
  });

  it('POST refuses to file another collection\'s #42 under BOOA #42', async () => {
    mockReceipt.mockImplementation(async () => registeredReceipt(dataUri({ nftOrigin: { contract: `eip155:360:${OTHER}`, tokenId: 42 } })));
    mockTokenURI = dataUri({ nftOrigin: { contract: `eip155:360:${OTHER}`, tokenId: 42 } });
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({}), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    expect(res.status).toBe(400);
    expect(mockRedisStore['agent:registry:360:42']).toBeUndefined();
  });

  const ADAPTER = '0xde152AfB7db5373F34876E1499fbD893A82dD336';
  const BOOA = '0x7aecA981734d133d3f695937508C48483BA6b654';
  const REFUSED = { error: 'booa.app saves adapter-bound registrations only' };

  function boundTo(contract: string, tokenId: bigint, holder: string) {
    mockReadContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
      if (functionName === 'bindingOf') return { standard: 0, tokenContract: contract, tokenId };
      if (functionName === 'ownerOf') return holder;
      if (functionName === 'tokenURI') return mockTokenURI;
      return null;
    });
  }

  it('POST does not save a wallet-owned registration of a BOOA', async () => {
    const uri = dataUri({ nftOrigin: { contract: SHAPE_BOOA, tokenId: 42 } });
    mockReceipt.mockImplementation(async () => registeredReceipt(uri));
    mockTokenURI = uri;
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({}), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(REFUSED);
    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  it('POST does not save a wallet-owned registration of another collection', async () => {
    mockOwnsBooa = false;
    const uri = dataUri({ nftOrigin: { contract: `eip155:360:${OTHER}`, tokenId: 42 } });
    mockReceipt.mockImplementation(async () => registeredReceipt(uri));
    mockTokenURI = uri;
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({ contract: OTHER }), { params: Promise.resolve({ chainId: '360', tokenId: '42' }) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(REFUSED);
    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  it('POST does not save a wallet-owned registration on a chain that has an adapter', async () => {
    const uri = dataUri({ nftOrigin: { contract: SHAPE_BOOA, tokenId: 42 } });
    mockReceipt.mockImplementation(async () => registeredReceipt(uri));
    mockTokenURI = uri;
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({}, 1), { params: Promise.resolve({ chainId: '1', tokenId: '42' }) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(REFUSED);
    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  it('POST counts a bound registration of another collection without touching BOOA #42', async () => {
    mockOwnsBooa = false;
    mockReceipt.mockImplementation(async () => registeredReceipt('', ADAPTER));
    mockTokenURI = '';
    boundTo(OTHER, 42n, WALLET);
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({ contract: OTHER }, 1), { params: Promise.resolve({ chainId: '1', tokenId: '42' }) });
    expect(res.status).toBe(200);
    expect(mockRedisStore[`bridge:registered:1:${OTHER}:42`]).toMatchObject({ agentId: 7, registeredBy: WALLET });
    expect(mockRedisStore['agent:registry:1:42']).toBeUndefined();
    expect(mockRedisStore['bridge:registered:1:42']).toBeUndefined();
  });

  it('POST saves a bound registration of a BOOA its holder made', async () => {
    mockReceipt.mockImplementation(async () => registeredReceipt('', ADAPTER));
    mockTokenURI = '';
    boundTo(BOOA, 42n, WALLET);
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({}, 1), { params: Promise.resolve({ chainId: '1', tokenId: '42' }) });
    expect(res.status).toBe(200);
    expect(mockRedisStore['agent:registry:1:42']).toMatchObject({ agentId: 7, registrantOwner: WALLET });
    expect(mockRedisStore['bridge:registered:1:42']).toMatchObject({ agentId: 7 });
  });

  it('POST does not save a bound registration whose NFT someone else holds', async () => {
    mockReceipt.mockImplementation(async () => registeredReceipt('', ADAPTER));
    mockTokenURI = '';
    boundTo(BOOA, 42n, '0x00000000000000000000000000000000000000b2');
    const { POST } = await import('@/app/api/agent-registry/[chainId]/[tokenId]/route');
    const res = await POST(post({}, 1), { params: Promise.resolve({ chainId: '1', tokenId: '42' }) });
    expect(res.status).toBe(400);
    expect(mockRedis.set).not.toHaveBeenCalled();
  });
});
