import { describe, it, expect } from 'vitest';
import { decodeFunctionData, encodeFunctionData } from 'viem';
import { accessRows, agentAddress, grantCall, revokeCall, type Delegation } from '@/lib/agent-access';
import { DELEGATE_REGISTRY, DELEGATE_REGISTRY_ABI, MANAGE_RIGHTS } from '@/lib/contracts/delegate-registry';

const BOOA = '0xbc48fD45aAaf6549293056606397D351a100b222';
const HOLDER = '0x1111111111111111111111111111111111111111';
const AGENT = '0x2222222222222222222222222222222222222222';
const OTHER = '0x3333333333333333333333333333333333333333';
const ZERO = `0x${'00'.repeat(32)}` as const;
const ELSE = `0x${'ab'.repeat(32)}` as const;

const row = (over: Partial<Delegation>): Delegation => ({ type_: 3, to: AGENT, from: HOLDER, rights: MANAGE_RIGHTS, contract_: BOOA, tokenId: 398n, amount: 0n, ...over });

describe('accessRows', () => {
  it('lists the permission given for this BOOA', () => {
    expect(accessRows([row({})], BOOA, 398)).toEqual([{ to: AGENT.toLowerCase(), scope: 'booa', rights: 'manage' }]);
  });

  it('leaves out another BOOA, another collection and another app', () => {
    const rows = accessRows([row({ tokenId: 399n }), row({ contract_: OTHER }), row({ rights: ELSE }), row({ type_: 4 })], BOOA, 398);
    expect(rows).toEqual([]);
  });

  it('marks collection-wide and wallet-wide entries, which also reach this BOOA', () => {
    const rows = accessRows([row({ type_: 2, tokenId: 0n }), row({ type_: 1, tokenId: 0n, contract_: '0x0000000000000000000000000000000000000000', rights: ZERO })], BOOA.toLowerCase(), 398);
    expect(rows).toEqual([
      { to: AGENT.toLowerCase(), scope: 'collection', rights: 'manage' },
      { to: AGENT.toLowerCase(), scope: 'wallet', rights: 'everything' },
    ]);
  });

  it('leaves out a collection-wide entry for another collection', () => {
    expect(accessRows([row({ type_: 2, contract_: OTHER })], BOOA, 398)).toEqual([]);
  });
});

describe('agentAddress', () => {
  it('accepts an address and returns it checksummed', () => {
    expect(agentAddress(AGENT, HOLDER)).toBe(AGENT);
    expect(agentAddress(`  ${BOOA.toLowerCase()} `, HOLDER)).toBe(BOOA);
  });

  it('refuses a bad address, the zero address and the holder itself', () => {
    expect(agentAddress('0x1234', HOLDER)).toBeNull();
    expect(agentAddress('0x0000000000000000000000000000000000000000', HOLDER)).toBeNull();
    expect(agentAddress(HOLDER.toUpperCase().replace('0X', '0x'), HOLDER)).toBeNull();
    expect(agentAddress('', HOLDER)).toBeNull();
    expect(agentAddress(BOOA.replace('fD45', 'Fd45'), HOLDER)).toBeNull();
  });
});

describe('grantCall and revokeCall', () => {
  it('gives the manage right for one BOOA only', () => {
    const call = grantCall(AGENT, BOOA, 398);
    expect(call.address).toBe(DELEGATE_REGISTRY);
    expect(call.functionName).toBe('delegateERC721');
    expect(call.args).toEqual([AGENT, BOOA, 398n, MANAGE_RIGHTS, true]);
  });

  it('takes back each kind of entry with the call that made it', () => {
    expect(revokeCall({ to: AGENT, scope: 'booa', rights: 'manage' }, BOOA, 398)).toMatchObject({ functionName: 'delegateERC721', args: [AGENT, BOOA, 398n, MANAGE_RIGHTS, false] });
    expect(revokeCall({ to: AGENT, scope: 'collection', rights: 'everything' }, BOOA, 398)).toMatchObject({ functionName: 'delegateContract', args: [AGENT, BOOA, ZERO, false] });
    expect(revokeCall({ to: AGENT, scope: 'wallet', rights: 'manage' }, BOOA, 398)).toMatchObject({ functionName: 'delegateAll', args: [AGENT, MANAGE_RIGHTS, false] });
  });

  it('uses the right the contracts read', () => {
    expect(MANAGE_RIGHTS).toBe('0xa4254b5cc365fef276e85a80be3ca9771d1b28dfda40c697381b15aa35898022');
  });

  it('encodes to calldata the registry can read back', () => {
    const call = grantCall(AGENT, BOOA, 398);
    const data = encodeFunctionData({ abi: call.abi, functionName: call.functionName, args: call.args });
    expect(decodeFunctionData({ abi: DELEGATE_REGISTRY_ABI, data })).toMatchObject({ functionName: 'delegateERC721', args: [AGENT, BOOA, 398n, MANAGE_RIGHTS, true] });
  });
});
