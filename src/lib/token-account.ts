import { concat, encodeAbiParameters, getContractAddress, keccak256, pad, type Hex } from 'viem';

// An NFT's own account (ERC-6551) as Tokenbound opens it: the registry, Tokenbound's account proxy and
// salt 0, the same on every EVM chain. Other account code or another salt gives another address, so this
// is the common one, not the only one.
export const TOKEN_ACCOUNT = {
  registry: '0x000000006551c19487814612e58FE06813775758',
  implementation: '0x55266d75D1a14E4572138116aF39863Ed6596E7F',
  salt: pad('0x0', { size: 32 }),
} as const;

/** The address the registry gives this NFT's Tokenbound account, opened or not (ERC-6551 `account()`). */
export function tokenAccount(chainId: number, contract: string, tokenId: string): Hex {
  const { registry, implementation, salt } = TOKEN_ACCOUNT;
  // ERC-1167 proxy code with the account's salt, chain and token appended, as the standard lays it out
  const code = concat([
    '0x3d60ad80600a3d3981f3363d3d373d3d3d363d73', implementation, '0x5af43d82803e903d91602b57fd5bf3',
    encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }, { type: 'address' }, { type: 'uint256' }], [salt, BigInt(chainId), contract as Hex, BigInt(tokenId)]),
  ]);
  return getContractAddress({ opcode: 'CREATE2', from: registry, salt, bytecodeHash: keccak256(code) });
}
