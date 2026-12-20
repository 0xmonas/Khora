import { keccak256, parseAbi, toBytes } from 'viem';

// delegate.xyz Registry v2: the same address on every chain, no owner, not upgradeable.
// BOOAPaint, BOOAConfig and the adapter read it with the right below.
export const DELEGATE_REGISTRY = '0x00000000000000447e69651d841bD8D104Bed493' as const;
export const MANAGE_RIGHTS = keccak256(toBytes('adapter8004.manage'));
export const ALL_RIGHTS = `0x${'00'.repeat(32)}` as const;

export const DELEGATE_REGISTRY_ABI = parseAbi([
  'struct Delegation { uint8 type_; address to; address from; bytes32 rights; address contract_; uint256 tokenId; uint256 amount; }',
  'function delegateAll(address to, bytes32 rights, bool enable) payable returns (bytes32)',
  'function delegateContract(address to, address contract_, bytes32 rights, bool enable) payable returns (bytes32)',
  'function delegateERC721(address to, address contract_, uint256 tokenId, bytes32 rights, bool enable) payable returns (bytes32)',
  'function getOutgoingDelegations(address from) view returns (Delegation[])',
  'function checkDelegateForERC721(address to, address from, address contract_, uint256 tokenId, bytes32 rights) view returns (bool)',
]);
