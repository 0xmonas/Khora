import { decodeAbiParameters, encodeDeployData, type PublicClient } from 'viem';

// Whether many addresses hold code, in one read each 500: the code below is never deployed, it runs inside
// eth_call and returns the sizes. Source (solc 0.8, optimizer on):
//   constructor(address[] memory a) { uint256[] memory s = new uint256[](a.length);
//     for (uint256 i; i < a.length; ++i) s[i] = a[i].code.length;
//     bytes memory out = abi.encode(s); assembly { return(add(out, 32), mload(out)) } }
export const CODE_SIZES_BYTECODE = '0x608060405234801561000f575f5ffd5b5060405161024438038061024483398101604081905261002e91610123565b5f81516001600160401b03811115610048576100486100f4565b604051908082528060200260200182016040528015610071578160200160208202803683370190505b5090505f5b82518110156100c857828181518110610091576100916101ed565b60200260200101516001600160a01b03163b8282815181106100b5576100b56101ed565b6020908102919091010152600101610076565b505f816040516020016100db9190610201565b6040516020818303038152906040529050805160208201f35b634e487b7160e01b5f52604160045260245ffd5b80516001600160a01b038116811461011e575f5ffd5b919050565b5f60208284031215610133575f5ffd5b81516001600160401b03811115610148575f5ffd5b8201601f81018413610158575f5ffd5b80516001600160401b03811115610171576101716100f4565b604051600582901b90603f8201601f191681016001600160401b038111828210171561019f5761019f6100f4565b6040529182526020818401810192908101878411156101bc575f5ffd5b6020850194505b838510156101e2576101d485610108565b8152602094850194016101c3565b509695505050505050565b634e487b7160e01b5f52603260045260245ffd5b602080825282518282018190525f918401906040840190835b8181101561023857835183526020938401939092019160010161021a565b50909594505050505056fe' as const;
const ABI = [{ type: 'constructor', inputs: [{ name: 'accounts', type: 'address[]' }] }] as const;
// What eth_call returns from a constructor is taken as contract code, which may not pass 24 KB (1,000 sizes do)
const PER_READ = 500;

/** The code size of each address, in order; null when any read fails, so half an answer is never used. */
export async function codeSizes(client: Pick<PublicClient, 'call'>, addresses: string[]): Promise<number[] | null> {
  const reads = Array.from({ length: Math.ceil(addresses.length / PER_READ) }, (_, i) => addresses.slice(i * PER_READ, (i + 1) * PER_READ));
  const read = async (chunk: string[]) => {
    const { data } = await client.call({ data: encodeDeployData({ abi: ABI, bytecode: CODE_SIZES_BYTECODE, args: [chunk as `0x${string}`[]] }) });
    const [sizes] = decodeAbiParameters([{ type: 'uint256[]' }], data ?? '0x');
    if (sizes.length !== chunk.length) throw new Error('short answer');
    return sizes.map(Number);
  };
  const out: number[] = [];
  // One read after another, each tried twice: reads fired at once pass the plan's pace and are refused
  for (const chunk of reads) {
    const sizes = await read(chunk).catch(() => new Promise((r) => setTimeout(r, 2000)).then(() => read(chunk))).catch(() => null);
    if (!sizes) return null;
    out.push(...sizes);
  }
  return out;
}
