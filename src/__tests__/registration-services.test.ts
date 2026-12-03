import { describe, it, expect } from 'vitest';
import { registrationServices } from '@/utils/helpers/exportFormats';

const uri = (o: object) => 'data:application/json;base64,' + Buffer.from(JSON.stringify(o)).toString('base64');

describe('registrationServices', () => {
  it('reads services, x402 and trust from an onchain agentURI', () => {
    const r = registrationServices(uri({
      services: [{ name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', skills: ['a/b'], domains: ['c'] }],
      x402Support: true,
      supportedTrust: ['reputation'],
    }));
    expect(r).toEqual({
      services: [{ name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', skills: ['a/b'], domains: ['c'] }],
      x402Support: true,
      supportedTrust: ['reputation'],
    });
  });

  it('accepts the pre-2026 endpoints field', () => {
    expect(registrationServices(uri({ endpoints: [{ name: 'MCP', endpoint: 'https://x.y/mcp' }] })).services)
      .toEqual([{ name: 'MCP', endpoint: 'https://x.y/mcp' }]);
  });

  it('drops malformed entries and anything that is not a data URI', () => {
    const r = registrationServices(uri({ services: [null, { name: 7 }, { name: 'A', endpoint: 5, skills: [1, 's'] }], x402Support: 'yes', supportedTrust: 'x' }));
    expect(r).toEqual({ services: [{ name: 'A', skills: ['s'] }], x402Support: false, supportedTrust: [] });
    expect(registrationServices('https://evil.example/agent.json')).toEqual({ services: [], x402Support: false, supportedTrust: [] });
    expect(registrationServices('data:application/json;base64,!!!')).toEqual({ services: [], x402Support: false, supportedTrust: [] });
  });
});
