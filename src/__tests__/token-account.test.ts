import { describe, it, expect } from 'vitest';
import { decodeAbiParameters, encodeAbiParameters } from 'viem';
import { tokenAccount } from '@/lib/token-account';
import { CODE_SIZES_BYTECODE, codeSizes } from '@/lib/server/code-sizes';

const addresses = (n: number) => Array.from({ length: n }, (_, i) => `0x${(i + 1).toString(16).padStart(40, '0')}`);

describe('NFT account', () => {
  it('works out the Tokenbound account an NFT has on chain', () => {
    // Opened on Ethereum mainnet by the ERC-6551 registry for this token
    expect(tokenAccount(1, '0x4b10701bfd7bfedc47d50562b76b436fbb5bdb3b', '5003').toLowerCase()).toBe('0x2999b3fdc2c52f1bfb4c4c072342ef094c486408');
    expect(tokenAccount(8453, '0x4b10701bfd7bfedc47d50562b76b436fbb5bdb3b', '5003').toLowerCase()).not.toBe('0x2999b3fdc2c52f1bfb4c4c072342ef094c486408');
  });

  it('reads the code size of many addresses in reads of 500', async () => {
    const sent: string[][] = [];
    const client = {
      call: async ({ data }: { data?: `0x${string}` }) => {
        // The constructor's argument is the address list at the end of the call data
        const list = decodeAbiParameters([{ type: 'address[]' }], `0x${data!.slice(CODE_SIZES_BYTECODE.length)}`)[0];
        sent.push([...list]);
        return { data: encodeAbiParameters([{ type: 'uint256[]' }], [list.map((a) => (a.endsWith('7') ? 173n : 0n))]) };
      },
    };
    const sizes = await codeSizes(client, addresses(1200));
    expect(sent.map((s) => s.length)).toEqual([500, 500, 200]);
    expect(sizes).toHaveLength(1200);
    expect(sizes?.[6]).toBe(173);
    expect(sizes?.[5]).toBe(0);
  });

  it('gives nothing when one read fails, so a half answer is never taken for a whole one', async () => {
    let n = 0;
    const client = { call: async () => { if (++n === 2) throw new Error('down'); return { data: encodeAbiParameters([{ type: 'uint256[]' }], [Array(500).fill(0n)]) }; } };
    expect(await codeSizes(client, addresses(900))).toBeNull();
  });
});
