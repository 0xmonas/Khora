'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useAccount, useChainId, useWriteContract, usePublicClient, useSwitchChain, useConfig } from 'wagmi';
import { getPublicClient } from '@wagmi/core';
import { decodeEventLog, isAddress } from 'viem';
import { useSiweStatus } from '@/components/providers/siwe-provider';
import { IDENTITY_REGISTRY_ABI, getRegistryAddress, isSupportedRegistryChain } from '@/lib/contracts/identity-registry';
import { BOOA_ADAPTER_ABI, getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { registerPlan, registerCall, type RegisterPlan } from '@/lib/bridge-register';
import { findBoundAgent, rememberBoundAgent, rememberSent, forgetSent, type ReadBinding } from '@/lib/bound-agent';
import { friendlyError } from '@/utils/helpers/friendlyError';
import { ensureSmallImageURI } from '@/utils/helpers/ensureSmallImageURI';
import { toAgentDataURI, traitsToAgent, toERC8004, nftOriginTokenId } from '@/utils/helpers/exportFormats';
import { getV2Address, isBooaContract } from '@/lib/contracts/booa-v2';
import { awakenedOnChain } from '@/lib/awakened-here';
import {
  decodeAgentWalletBlob,
  checkAgentWalletBlobSignature,
  type AgentWalletBlob,
} from '@/lib/contracts/agent-wallet';
import type { AgentService } from '@/types/agent';
import type { NFTItem } from '@/app/api/fetch-nfts/route';
import { skillLabelsToSlugs, domainLabelsToSlugs, skillSlugsToLabels, domainSlugsToLabels } from '@/lib/oasf-taxonomy';

export type BridgeStep = 'select' | 'configure' | 'registering' | 'complete';

import { CHAIN_CONFIG, type SupportedChain } from '@/types/agent';

const SUPPORTED_CHAINS = Object.keys(CHAIN_CONFIG) as SupportedChain[];
type BridgeChain = SupportedChain;

const CHAIN_IDS: Record<string, number> = Object.fromEntries(
  Object.entries(CHAIN_CONFIG).map(([key, val]) => [key, val.chainId])
);

const BOOA_ORIGIN_CHAIN_IDS = [1, 360, 11011];
function isBooaOriginContract(caipContract: string): boolean {
  const addr = (caipContract.split(':')[2] || '').toLowerCase();
  if (!addr) return false;
  return BOOA_ORIGIN_CHAIN_IDS.some((id) => {
    const a = getV2Address(id);
    return !!a && a.length > 2 && a.toLowerCase() === addr;
  });
}

export interface LinkPreview {
  blob: AgentWalletBlob;
  agentTokenId: number;
  agentChainId: number;
  adapterAddress: `0x${string}`;
  sigState: 'ok' | 'unrecoverable';
}

interface BridgeContextType {
  // NFT listing
  nfts: NFTItem[];
  loading: boolean;
  loadMore: () => void;
  hasMore: boolean;
  selectedChain: BridgeChain;

  // Selected NFT
  selectedNFT: NFTItem | null;
  selectNFT: (nft: NFTItem) => void;
  clearSelection: () => void;
  isExistingAgent: boolean;
  isAdapterBound: boolean;
  configLoading: boolean;
  // Whether Bridge can register the selected NFT, and why not (null = an existing agent is open)
  plan: RegisterPlan | null;
  // Name of the NFT whose bound agent was opened for editing (null = opened another way)
  openedFor: string | null;

  // ERC-8004 config (pre-filled from NFT metadata, user-editable)
  agentName: string;
  setAgentName: (name: string) => void;
  agentDescription: string;
  setAgentDescription: (desc: string) => void;
  agentImage: string;
  erc8004Services: AgentService[];
  setErc8004Services: (s: AgentService[]) => void;
  selectedSkills: string[];
  setSelectedSkills: (s: string[]) => void;
  selectedDomains: string[];
  setSelectedDomains: (d: string[]) => void;
  x402Support: boolean;
  setX402Support: (v: boolean) => void;
  supportedTrust: string[];
  setSupportedTrust: (t: string[]) => void;

  // Registration / Update
  step: BridgeStep;
  registryAgentId: bigint | null;
  registerTxHash: `0x${string}` | null;
  error: string | null;
  register: () => Promise<void>;
  updateAgent: () => Promise<void>;
  reset: () => void;
  isModalOpen: boolean;
  closeModal: () => void;

  // Sync a BOOA-origin agent's metadata back to the NFT's on-chain traits
  ogDrift: boolean;
  canSyncToOG: boolean;
  syncToOG: () => Promise<void>;

  // Link a runtime (agent) wallet via adapter.setAgentWallet
  agentWallet: string | null;
  linkStatus: 'idle' | 'linking' | 'success' | 'error';
  linkError: string | null;
  linkTxHash: `0x${string}` | null;
  linkPreview: LinkPreview | null;
  prepareLink: (blob: string) => Promise<void>;
  confirmLink: () => Promise<void>;
  cancelLink: () => void;
  // Runtime deep-link: a ?link=<blob> in the URL pre-fills the link code so the
  // holder just selects the agent and confirms (no copy-paste from the runtime).
  pendingLinkBlob: string | null;
  pendingLinkAgentId: number | null;
}

const BridgeContext = createContext<BridgeContextType | undefined>(undefined);

export function useBridge() {
  const ctx = useContext(BridgeContext);
  if (!ctx) throw new Error('useBridge must be used within BridgeProvider');
  return ctx;
}

export function BridgeProvider({ children }: { children: React.ReactNode }) {
  const { address, isConnected } = useAccount();
  const walletChainId = useChainId();
  const publicClient = usePublicClient();
  const siweStatus = useSiweStatus();
  const isAuthenticated = siweStatus === 'authenticated';
  const { writeContractAsync } = useWriteContract();
  const { switchChainAsync } = useSwitchChain();
  const wagmiConfig = useConfig();

  // NFT listing state
  const [nfts, setNfts] = useState<NFTItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [pageKey, setPageKey] = useState<string | null>(null);
  const selectedChain = useMemo<BridgeChain>(() => {
    return SUPPORTED_CHAINS.find((key) => CHAIN_CONFIG[key].chainId === walletChainId) ?? 'ethereum';
  }, [walletChainId]);

  // Selected NFT
  const [selectedNFT, setSelectedNFT] = useState<NFTItem | null>(null);
  const [isExistingAgent, setIsExistingAgent] = useState(false);
  const [isAdapterBound, setIsAdapterBound] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [preservedNftOrigin, setPreservedNftOrigin] = useState<{
    contract: string;
    tokenId: number | string;
    originalOwner: string;
  } | null>(null);
  const [ogDrift, setOgDrift] = useState(false);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  // Bumped on every selection, so a slow lookup for an earlier NFT cannot replace a later one.
  const selectSeq = useRef(0);
  // Runtime (agent) wallet linked onchain via adapter.setAgentWallet
  const [agentWallet, setAgentWalletState] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<'idle' | 'linking' | 'success' | 'error'>('idle');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkTxHash, setLinkTxHash] = useState<`0x${string}` | null>(null);
  const [pendingLinkBlob, setPendingLinkBlob] = useState<string | null>(null);
  const [pendingLinkAgentId, setPendingLinkAgentId] = useState<number | null>(null);
  const [linkPreview, setLinkPreview] = useState<LinkPreview | null>(null);

  // Read ?link=<blob> once on mount: the runtime hands the holder a
  // booa.app/bridge?link=… deep-link, so linking is select-agent + confirm.
  // The param is stripped from the URL immediately so the code does not linger in
  // history, referrers or analytics beacons.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('link');
    if (!raw) return;
    params.delete('link');
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
    );
    const blob = decodeAgentWalletBlob(raw);
    if (!blob) return;
    setPendingLinkBlob(raw);
    setPendingLinkAgentId(Number(blob.agentId));
  }, []);

  // 8004 config
  const [agentName, setAgentName] = useState('');
  const [agentDescription, setAgentDescription] = useState('');
  const [agentImage, setAgentImage] = useState('');
  const [erc8004Services, setErc8004Services] = useState<AgentService[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedDomains, setSelectedDomains] = useState<string[]>([]);
  const [x402Support, setX402Support] = useState(false);
  const [supportedTrust, setSupportedTrust] = useState<string[]>([]);

  // Registration
  const [step, setStep] = useState<BridgeStep>('select');
  const [registryAgentId, setRegistryAgentId] = useState<bigint | null>(null);
  const [registerTxHash, setRegisterTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch NFTs when address or chain changes
  const fetchNFTs = useCallback(async (key?: string | null) => {
    if (!address) return;
    setLoading(true);
    setError(null);
    try {
      const url = new URL('/api/fetch-nfts', window.location.origin);
      url.searchParams.set('address', address);
      url.searchParams.set('chain', selectedChain);
      if (key) url.searchParams.set('pageKey', key);

      const res = await fetch(url.toString());
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to fetch NFTs');

      if (key) {
        setNfts(prev => [...prev, ...data.nfts]);
      } else {
        setNfts(data.nfts || []);
      }
      setPageKey(data.pageKey || null);
      setHasMore(!!data.pageKey);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch NFTs';
      setError(friendlyError(msg));
    } finally {
      setLoading(false);
    }
  }, [address, selectedChain]);

  useEffect(() => {
    if (isConnected && address) {
      setNfts([]);
      setPageKey(null);
      setHasMore(false);
      fetchNFTs();
    }
  }, [isConnected, address, selectedChain, fetchNFTs]);

  const loadMore = useCallback(() => {
    if (pageKey && !loading) fetchNFTs(pageKey);
  }, [pageKey, loading, fetchNFTs]);

  const readBinding = useCallback<ReadBinding>(async (chainId, agentId) => {
    const adapter = getAdapterAddress(chainId);
    const client = getPublicClient(wagmiConfig, { chainId });
    if (!adapter || !client) throw new Error('No adapter client');
    const binding = await client.readContract({
      address: adapter,
      abi: BOOA_ADAPTER_ABI,
      functionName: 'bindingOf',
      args: [BigInt(agentId)],
    });
    return { boundAddress: binding.tokenContract, tokenId: binding.tokenId };
  }, [wagmiConfig]);

  const selectRef = useRef<(nft: NFTItem, openedForName?: string | null) => Promise<void>>(async () => {});

  // Select NFT or Agent and auto-fill config
  const select = useCallback(async (nft: NFTItem, openedForName: string | null = null) => {
    // Check if this is an existing agent (from discover-agents, contractAddress='0x8004')
    const existing = nft.contractAddress === '0x8004';
    if (!existing && !isAddress(nft.contractAddress)) {
      setSelectedNFT(null);
      setError('Invalid NFT contract address.');
      return;
    }
    const seq = ++selectSeq.current;
    // A later selection, or Back, makes everything still loading for this one stale.
    const stale = () => selectSeq.current !== seq;
    setSelectedNFT(nft);
    setError(null);
    setOgDrift(false);
    setOpenedFor(openedForName);

    setIsExistingAgent(existing);
    setIsAdapterBound(false);
    setAgentWalletState(null);
    setLinkStatus('idle');
    setLinkError(null);
    setLinkTxHash(null);

    if (existing) {
      // Loading from the first moment: the action button stays off until the agent's own data is in.
      setConfigLoading(true);
      // Probe agent-binding metadata to know whether edits must route through adapter.
      const agentChainId = CHAIN_IDS[nft.chain];
      const adapterAddress = agentChainId ? getAdapterAddress(agentChainId) : null;
      if (adapterAddress && agentChainId) {
        try {
          const { createPublicClient, http } = await import('viem');
          const { CHAIN_CONFIG } = await import('@/types/agent');
          const cfg = Object.values(CHAIN_CONFIG).find(c => c.chainId === agentChainId);
          if (cfg) {
            const { fallback } = await import('viem');
            const probeClient = createPublicClient({ transport: fallback(cfg.rpcUrls.map((u: string) => http(u))) });
            // Bound == the adapter owns the 8004 agent. ownerOf is the on-chain
            // truth for every bound agent.
            let owner8004: string | null = null;
            try {
              owner8004 = (await probeClient.readContract({
                address: getRegistryAddress(agentChainId),
                abi: IDENTITY_REGISTRY_ABI,
                functionName: 'ownerOf',
                args: [BigInt(parseInt(nft.tokenId))],
              }) as string).toLowerCase();
            } catch { /* burned/invalid */ }
            if (stale()) return;
            if (owner8004 && owner8004 === adapterAddress.toLowerCase()) {
              setIsAdapterBound(true);
              // Read the currently-linked runtime wallet (0x0 = none linked yet).
              try {
                const w = await probeClient.readContract({
                  address: adapterAddress,
                  abi: BOOA_ADAPTER_ABI,
                  functionName: 'getAgentWallet',
                  args: [BigInt(parseInt(nft.tokenId))],
                }) as `0x${string}`;
                if (stale()) return;
                setAgentWalletState(w && w !== '0x0000000000000000000000000000000000000000' ? w.toLowerCase() : null);
              } catch { if (!stale()) setAgentWalletState(null); }
            }
          }
        } catch { /* no binding → leave as false */ }
      }

      if (stale()) return;
      // Existing agent — fetch full registration data via /api/fetch-agent
      setAgentName(nft.name || '');
      setAgentDescription(nft.description || '');
      setAgentImage(nft.image || '');
      setConfigLoading(true);
      setStep('configure');

      try {
        const res = await fetch('/api/fetch-agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chain: nft.chain, agentId: parseInt(nft.tokenId) }),
        });
        const data = await res.json();
        if (stale()) return;
        if (data.registration) {
          const reg = data.registration;
          setAgentName(reg.name || nft.name || '');
          setAgentDescription(reg.description || '');
          if (reg.image) setAgentImage(reg.image);

          const services: AgentService[] = (reg.services || []).map((s: AgentService) => ({
            name: s.name || 'web',
            endpoint: s.endpoint || '',
            version: s.version || '1',
            ...(s.skills ? { skills: s.skills } : {}),
            ...(s.domains ? { domains: s.domains } : {}),
          }));
          setErc8004Services(services);

          const allSkillSlugs: string[] = [];
          const allDomainSlugs: string[] = [];
          for (const svc of reg.services || []) {
            if (svc.skills) allSkillSlugs.push(...svc.skills);
            if (svc.domains) allDomainSlugs.push(...svc.domains);
          }
          // Convert on-chain OASF slugs → human-readable labels for UI
          if (allSkillSlugs.length) setSelectedSkills(Array.from(new Set(skillSlugsToLabels(allSkillSlugs))));
          if (allDomainSlugs.length) setSelectedDomains(Array.from(new Set(domainSlugsToLabels(allDomainSlugs))));
          if (reg.x402Support !== undefined) setX402Support(!!reg.x402Support);
          if (reg.supportedTrust?.length) setSupportedTrust(reg.supportedTrust);

          if (reg.nftOrigin && typeof reg.nftOrigin === 'object') {
            const o = reg.nftOrigin as { contract?: unknown; tokenId?: unknown; originalOwner?: unknown };
            if (typeof o.contract === 'string' && (typeof o.tokenId === 'number' || typeof o.tokenId === 'string') && typeof o.originalOwner === 'string') {
              setPreservedNftOrigin({
                contract: o.contract,
                tokenId: o.tokenId,
                originalOwner: o.originalOwner,
              });

              if (isBooaOriginContract(o.contract)) {
                try {
                  const tRes = await fetch(`/api/booa-token?network=mainnet&tokenId=${Number(o.tokenId)}`);
                  if (tRes.ok) {
                    const tData = await tRes.json();
                    if (stale()) return;
                    const tAttrs = (tData.attributes || []) as { trait_type: string; value: string }[];
                    const ogName = String(tData.name || '').trim();
                    const ogDesc = (tAttrs.find(a => a.trait_type === 'Description')?.value || '').trim();
                    const nameDrift = !!ogName && String(reg.name || '').trim() !== ogName;
                    const descDrift = !!ogDesc && String(reg.description || '').trim() !== ogDesc;
                    setOgDrift(nameDrift || descDrift);
                  }
                } catch { /* drift unknown → leave false */ }
              }
            }
          }
        }
      } catch { /* silent — basic info already set */ }
      finally { if (!stale()) setConfigLoading(false); }
    } else {
      const attrs = nft.raw.attributes || [];
      const findAttr = (key: string) => attrs.find(a => a.trait_type?.toLowerCase() === key.toLowerCase())?.value;
      const isBOOA = nft.collection?.toLowerCase().includes('booa') || /^BOOA #\d+$/i.test(nft.name || '');
      const characterDesc = isBOOA ? (findAttr('Description') as string | undefined) : undefined;

      setAgentName(nft.name || `${nft.collection} #${nft.tokenId}`);
      setAgentDescription(characterDesc || nft.description || '');
      setAgentImage(isBooaContract(nft.contractAddress) ? `https://booa.app/api/booa-image/${Number(nft.tokenId)}` : (nft.image || ''));

      const skillTypes = new Set(['skill', 'ability', 'power', 'class', 'trait']);
      const domainTypes = new Set(['domain', 'category', 'type', 'faction', 'realm']);

      setSelectedSkills(attrs.filter(a => skillTypes.has(a.trait_type.toLowerCase())).map(a => a.value));
      setSelectedDomains(attrs.filter(a => domainTypes.has(a.trait_type.toLowerCase())).map(a => a.value));
      setErc8004Services([]);
      setX402Support(false);
      setSupportedTrust([]);
      setPreservedNftOrigin(null);
      setConfigLoading(false);
      setStep('configure');

      // An NFT that already has a bound agent opens that agent instead of a second
      // registration. A lookup that cannot answer leaves the form; register() asks again.
      const plan = registerPlan(nft);
      if (plan.ok) {
        try {
          const bound = await findBoundAgent(
            { chainId: plan.chainId, contractAddress: nft.contractAddress, tokenId: nft.tokenId },
            { readBinding, booaCheck: (tokenId) => awakenedOnChain(tokenId, { tries: 5 }) },
          );
          if (bound !== null && selectSeq.current === seq) {
            await selectRef.current({
              ...nft,
              contractAddress: '0x8004',
              tokenId: String(bound),
              collection: `8004 · ${CHAIN_CONFIG[nft.chain as SupportedChain]?.name ?? nft.chain}`,
              tokenType: 'ERC721',
              raw: { attributes: [] },
            }, nft.name || `${nft.collection} #${nft.tokenId}`);
          }
        } catch { /* no answer: the check before sending decides */ }
      }
    }
  }, [readBinding]);
  useEffect(() => { selectRef.current = select; }, [select]);
  const selectNFT = useCallback((nft: NFTItem) => { void select(nft); }, [select]);


  const clearSelection = useCallback(() => {
    setSelectedNFT(null);
    setIsExistingAgent(false);
    setIsAdapterBound(false);
    setConfigLoading(false);
    setAgentName('');
    setAgentDescription('');
    setAgentImage('');
    setErc8004Services([]);
    setSelectedSkills([]);
    setSelectedDomains([]);
    setX402Support(false);
    setSupportedTrust([]);
    setPreservedNftOrigin(null);
    setOgDrift(false);
    selectSeq.current++;
    setOpenedFor(null);
    setAgentWalletState(null);
    setLinkStatus('idle');
    setLinkError(null);
    setLinkTxHash(null);
    setError(null);
    setStep('select');
  }, []);

  // Max agentURI size (100KB) — prevents excessive gas costs and abuse
  const MAX_AGENT_URI_BYTES = 100_000;

  // Build ERC-8004 registration JSON
  const buildRegistrationJSON = useCallback(() => {
    const cleanedServices = erc8004Services.filter(s => s.endpoint.trim() || s.name === 'OASF');

    // Convert UI labels → OASF slugs for ERC-8004 registration
    const skillSlugs = skillLabelsToSlugs(selectedSkills);
    const domainSlugs = domainLabelsToSlugs(selectedDomains);
    let hasOASF = false;
    const enrichedServices = cleanedServices.map(s => {
      if (s.name === 'OASF') {
        hasOASF = true;
        return {
          ...s,
          skills: Array.from(new Set([...(s.skills || []), ...skillSlugs])),
          domains: Array.from(new Set([...(s.domains || []), ...domainSlugs])),
        };
      }
      return s;
    });
    if (!hasOASF && (skillSlugs.length || domainSlugs.length)) {
      enrichedServices.push({
        name: 'OASF',
        endpoint: 'https://github.com/agntcy/oasf/',
        version: '0.8.0',
        skills: skillSlugs,
        domains: domainSlugs,
      });
    }

    for (const svc of enrichedServices) {
      if (svc.name === 'OASF' && !svc.endpoint.trim()) {
        svc.endpoint = 'https://github.com/agntcy/oasf/';
      }
    }

    let nftOriginData: { nftOrigin: { contract: string; tokenId: number | string; originalOwner: string } } | Record<string, never> = {};
    if (preservedNftOrigin) {
      nftOriginData = { nftOrigin: preservedNftOrigin };
    } else if (selectedNFT && selectedNFT.contractAddress !== '0x8004' && address) {
      nftOriginData = {
        nftOrigin: {
          contract: `eip155:${selectedNFT.chainId}:${selectedNFT.contractAddress}`,
          tokenId: nftOriginTokenId(selectedNFT.tokenId),
          originalOwner: address.toLowerCase(),
        },
      };
    }

    return {
      type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1' as const,
      name: agentName,
      description: agentDescription,
      image: '', // will be set after ensureSmallImageURI
      services: enrichedServices,
      active: enrichedServices.some(s => s.endpoint?.trim() !== ''),
      x402Support,
      supportedTrust: supportedTrust.length ? supportedTrust : undefined,
      updatedAt: Math.floor(Date.now() / 1000),
      registeredVia: 'https://booa.app',
      ...nftOriginData,
    };
  }, [erc8004Services, selectedSkills, selectedDomains, agentName, agentDescription, x402Support, supportedTrust, selectedNFT, address, preservedNftOrigin]);

  // Register NEW agent, bound to the NFT through the adapter
  const sendRegister = useCallback(async () => {
    if (!selectedNFT || !address) return;
    if (!isAuthenticated) {
      setError('Please connect and sign in with your wallet to continue.');
      return;
    }
    const plan = registerPlan(selectedNFT);
    if (!plan.ok) {
      setError(plan.message);
      return;
    }
    // The agent is registered on the NFT's own chain: the adapter reads the NFT's owner there.
    const targetChainId = plan.chainId;

    // Auto-switch wallet to the correct chain if needed
    if (walletChainId !== targetChainId) {
      try {
        await switchChainAsync({ chainId: targetChainId });
      } catch {
        setError(`Please switch your wallet to ${CHAIN_CONFIG[selectedNFT.chain as SupportedChain]?.name ?? selectedNFT.chain} to register.`);
        return;
      }
    }

    setError(null);
    setStep('registering');
    setIsModalOpen(true);
    setRegisterTxHash(null);
    setRegistryAgentId(null);

    try {
      const registration = buildRegistrationJSON();
      registration.image = await ensureSmallImageURI(agentImage);

      const jsonStr = JSON.stringify(registration);
      if (new Blob([jsonStr]).size > MAX_AGENT_URI_BYTES) {
        throw new Error('Registration data too large. Please reduce services, skills, or image size.');
      }
      // Add registrations array for bidirectional on-chain link (IA004)
      const regAddr = getRegistryAddress(targetChainId);
      (registration as Record<string, unknown>).registrations = [{ agentRegistry: `eip155:${targetChainId}:${regAddr}` }];

      const agentURI = toAgentDataURI(registration);

      // The adapter mints a second agent for an NFT that is already bound; ask first.
      const target = { chainId: targetChainId, contractAddress: selectedNFT.contractAddress, tokenId: selectedNFT.tokenId };
      const existing = await findBoundAgent(target, { readBinding });
      if (existing !== null) {
        throw new Error(`This NFT already has agent #${existing}. Nothing was sent.`);
      }

      const hash = await writeContractAsync(registerCall(plan, selectedNFT, agentURI));
      // Until this confirms, a retry would mint a second agent that no index can see yet.
      rememberSent(target);

      setRegisterTxHash(hash);

      // Get a public client for the target chain (publicClient hook may still reference old chain after switch)
      const client = getPublicClient(wagmiConfig, { chainId: targetChainId }) || publicClient;
      if (!client) throw new Error('No public client');
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status === 'reverted') {
        forgetSent(target);
        throw new Error('Transaction reverted');
      }

      let registeredAgentId: bigint | null = null;
      for (const log of receipt.logs) {
        try {
          const decoded = decodeEventLog({
            abi: IDENTITY_REGISTRY_ABI,
            data: log.data,
            topics: log.topics,
          });
          if (decoded.eventName === 'Registered' && 'agentId' in decoded.args) {
            registeredAgentId = decoded.args.agentId as bigint;
            break;
          }
        } catch { continue; }
      }

      if (registeredAgentId === null) {
        throw new Error('Could not find Registered event in transaction');
      }

      setRegistryAgentId(registeredAgentId);
      rememberBoundAgent(target, Number(registeredAgentId));
      setStep('complete');

      // Notify server to persist registry data in Redis
      fetch(`/api/agent-registry/${targetChainId}/${selectedNFT.tokenId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-siwe-address': address },
        body: JSON.stringify({ address, registryAgentId: Number(registeredAgentId), txHash: hash, contract: selectedNFT.contractAddress }),
      }).catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (msg.includes('User rejected') || msg.includes('user rejected') || msg.includes('denied')) {
        setStep('configure');
        setIsModalOpen(false);
        return;
      }
      setError(friendlyError(msg));
      setStep('configure');
      setIsModalOpen(false);
    }
  }, [selectedNFT, address, isAuthenticated, walletChainId, agentImage, buildRegistrationJSON, writeContractAsync, switchChainAsync, wagmiConfig, publicClient, readBinding]);

  // One registration at a time: a second click while the wallet is switching chains must not start another.
  const sending = useRef(false);
  const register = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      await sendRegister();
    } finally {
      sending.current = false;
    }
  }, [sendRegister]);

  // Update EXISTING agent on Identity Registry (setAgentURI)
  const updateAgent = useCallback(async () => {
    if (!selectedNFT || !address) return;
    if (!isAuthenticated) {
      setError('Please connect and sign in with your wallet to continue.');
      return;
    }

    const agentTokenId = parseInt(selectedNFT.tokenId);
    const agentChainId = CHAIN_IDS[selectedNFT.chain] || walletChainId;
    const registryAddress = getRegistryAddress(agentChainId);

    if (!isSupportedRegistryChain(agentChainId)) {
      setError('This chain is not supported for agent updates.');
      return;
    }

    // Auto-switch wallet to the correct chain if needed
    if (walletChainId !== agentChainId) {
      try {
        await switchChainAsync({ chainId: agentChainId });
      } catch {
        const chainName = SUPPORTED_CHAINS.find(c => CHAIN_IDS[c] === agentChainId) || selectedNFT.chain;
        setError(`Please switch your wallet to ${chainName} to update this agent.`);
        return;
      }
    }

    setError(null);
    setStep('registering');
    setIsModalOpen(true);
    setRegisterTxHash(null);

    try {
      const registration = buildRegistrationJSON();
      registration.image = await ensureSmallImageURI(agentImage);

      const jsonStr = JSON.stringify(registration);
      if (new Blob([jsonStr]).size > MAX_AGENT_URI_BYTES) {
        throw new Error('Registration data too large. Please reduce services, skills, or image size.');
      }
      // Add registrations array with agentId for bidirectional on-chain link (IA004)
      const regAddr = getRegistryAddress(agentChainId);
      (registration as Record<string, unknown>).registrations = [{
        agentId: agentTokenId,
        agentRegistry: `eip155:${agentChainId}:${regAddr}`,
      }];

      const agentURI = toAgentDataURI(registration);

      const client = getPublicClient(wagmiConfig, { chainId: agentChainId }) || publicClient;
      if (!client) throw new Error('No public client');

      const adapterAddress = getAdapterAddress(agentChainId);
      let isAdapterBound = false;
      if (adapterAddress) {
        try {
          const bindingMeta = await client.readContract({
            address: registryAddress,
            abi: IDENTITY_REGISTRY_ABI,
            functionName: 'getMetadata',
            args: [BigInt(agentTokenId), 'agent-binding'],
          }) as `0x${string}`;
          isAdapterBound = !!bindingMeta && bindingMeta.toLowerCase() === adapterAddress.toLowerCase();
        } catch { /* no binding metadata → native agent */ }
      }

      const hash = isAdapterBound
        ? await writeContractAsync({
            address: adapterAddress!,
            chainId: agentChainId,
            abi: BOOA_ADAPTER_ABI,
            functionName: 'setAgentURI',
            args: [BigInt(agentTokenId), agentURI],
          })
        : await writeContractAsync({
            address: registryAddress,
            chainId: agentChainId,
            abi: IDENTITY_REGISTRY_ABI,
            functionName: 'setAgentURI',
            args: [BigInt(agentTokenId), agentURI],
          });

      setRegisterTxHash(hash);

      await client.waitForTransactionReceipt({ hash });

      setRegistryAgentId(BigInt(agentTokenId));
      setStep('complete');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed';
      if (msg.includes('User rejected') || msg.includes('user rejected') || msg.includes('denied')) {
        setStep('configure');
        setIsModalOpen(false);
        return;
      }
      setError(friendlyError(msg));
      setStep('configure');
      setIsModalOpen(false);
    }
  }, [selectedNFT, address, isAuthenticated, walletChainId, agentImage, buildRegistrationJSON, writeContractAsync, switchChainAsync, wagmiConfig, publicClient]);

  const syncToOG = useCallback(async () => {
    if (!selectedNFT || !address || !preservedNftOrigin) return;
    if (!isAuthenticated) {
      setError('Please connect and sign in with your wallet to continue.');
      return;
    }

    const agentTokenId = parseInt(selectedNFT.tokenId);
    const agentChainId = CHAIN_IDS[selectedNFT.chain] || walletChainId;
    const registryAddress = getRegistryAddress(agentChainId);

    if (!isSupportedRegistryChain(agentChainId)) {
      setError('This chain is not supported for agent updates.');
      return;
    }

    if (walletChainId !== agentChainId) {
      try {
        await switchChainAsync({ chainId: agentChainId });
      } catch {
        const chainName = SUPPORTED_CHAINS.find(c => CHAIN_IDS[c] === agentChainId) || selectedNFT.chain;
        setError(`Please switch your wallet to ${chainName} to update this agent.`);
        return;
      }
    }

    setError(null);
    setStep('registering');
    setIsModalOpen(true);
    setRegisterTxHash(null);

    try {
      const res = await fetch(`/api/booa-token?network=mainnet&tokenId=${Number(preservedNftOrigin.tokenId)}`);
      if (!res.ok) throw new Error('Could not load BOOA traits. Try again.');
      const data = await res.json();
      const attributes = (data.attributes || []) as { trait_type: string; value: string }[];
      if (attributes.length === 0) throw new Error('BOOA traits unavailable. Try again.');

      const registration = toERC8004(traitsToAgent(attributes), preservedNftOrigin, {
        agentId: agentTokenId,
        agentRegistry: `eip155:${agentChainId}:${registryAddress}`,
      });
      registration.name = String(data.name || `BOOA #${preservedNftOrigin.tokenId}`);
      registration.image = `https://booa.app/api/booa-image/${preservedNftOrigin.tokenId}`;
      const agentURI = toAgentDataURI(registration);

      const client = getPublicClient(wagmiConfig, { chainId: agentChainId }) || publicClient;
      if (!client) throw new Error('No public client');

      const adapterAddress = getAdapterAddress(agentChainId);
      let bound = false;
      if (adapterAddress) {
        try {
          const bindingMeta = await client.readContract({
            address: registryAddress,
            abi: IDENTITY_REGISTRY_ABI,
            functionName: 'getMetadata',
            args: [BigInt(agentTokenId), 'agent-binding'],
          }) as `0x${string}`;
          bound = !!bindingMeta && bindingMeta.toLowerCase() === adapterAddress.toLowerCase();
        } catch { /* no binding metadata → native agent */ }
      }

      const hash = bound
        ? await writeContractAsync({
            address: adapterAddress!,
            chainId: agentChainId,
            abi: BOOA_ADAPTER_ABI,
            functionName: 'setAgentURI',
            args: [BigInt(agentTokenId), agentURI],
          })
        : await writeContractAsync({
            address: registryAddress,
            chainId: agentChainId,
            abi: IDENTITY_REGISTRY_ABI,
            functionName: 'setAgentURI',
            args: [BigInt(agentTokenId), agentURI],
          });

      setRegisterTxHash(hash);
      await client.waitForTransactionReceipt({ hash });

      setRegistryAgentId(BigInt(agentTokenId));
      setOgDrift(false);
      setStep('complete');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      if (msg.includes('User rejected') || msg.includes('user rejected') || msg.includes('denied')) {
        setStep('configure');
        setIsModalOpen(false);
        return;
      }
      setError(friendlyError(msg));
      setStep('configure');
      setIsModalOpen(false);
    }
  }, [selectedNFT, address, isAuthenticated, preservedNftOrigin, walletChainId, switchChainAsync, writeContractAsync, wagmiConfig, publicClient]);

  const canSyncToOG = !!(
    isExistingAgent &&
    preservedNftOrigin &&
    isBooaOriginContract(preservedNftOrigin.contract)
  );

  // Stage 1 of linking an agent wallet. Decodes and fully validates the link code,
  // recovers its signer locally, and surfaces the wallet address for the holder to
  // confirm. Nothing is signed or sent here — the address a link code binds must be
  // visible before the holder approves it.
  const prepareLink = useCallback(async (blobStr: string) => {
    setLinkPreview(null);
    if (!selectedNFT || !address) return;
    if (!isAuthenticated) {
      setLinkStatus('error');
      setLinkError('Please connect and sign in with your wallet to continue.');
      return;
    }
    const agentTokenId = parseInt(selectedNFT.tokenId);
    const agentChainId = CHAIN_IDS[selectedNFT.chain] || walletChainId;
    const adapterAddress = getAdapterAddress(agentChainId);
    if (!adapterAddress) {
      setLinkStatus('error');
      setLinkError('Binding adapter is not available on this chain.');
      return;
    }

    const blob = decodeAgentWalletBlob(blobStr);
    if (!blob) {
      setLinkStatus('error');
      setLinkError('Invalid link payload. Copy it exactly from your runtime.');
      return;
    }
    if (blob.chainId !== agentChainId) {
      setLinkStatus('error');
      setLinkError(`This link is for a different chain (id ${blob.chainId}).`);
      return;
    }
    if (blob.agentId !== String(agentTokenId)) {
      setLinkStatus('error');
      setLinkError(`This link is for agent #${blob.agentId}, not the selected #${agentTokenId}.`);
      return;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (Number(blob.deadline) < nowSec) {
      setLinkStatus('error');
      setLinkError('This link has expired. Generate a fresh one — new links are valid for about 4 minutes.');
      return;
    }
    if (Number(blob.deadline) > nowSec + 300) {
      setLinkStatus('error');
      setLinkError('This link was generated by an outdated runtime (deadline beyond the registry’s 5-minute cap) and would revert on-chain. Update the template and generate a fresh link.');
      return;
    }

    const sigState = await checkAgentWalletBlobSignature(
      blob,
      getRegistryAddress(agentChainId),
      adapterAddress,
    );
    if (sigState === 'mismatch') {
      setLinkStatus('error');
      setLinkError('This link code is not signed by the wallet it asks to bind. Do not use it.');
      return;
    }

    setLinkError(null);
    setLinkStatus('idle');
    setLinkPreview({ blob, agentTokenId, agentChainId, adapterAddress, sigState });
  }, [selectedNFT, address, isAuthenticated, walletChainId]);

  const cancelLink = useCallback(() => {
    setLinkPreview(null);
    setLinkError(null);
  }, []);

  // Stage 2: the holder has seen the wallet address and approved it.
  const confirmLink = useCallback(async () => {
    if (!linkPreview) return;
    const { blob, agentTokenId, agentChainId, adapterAddress } = linkPreview;

    // Re-check expiry: the holder may have sat on the confirm dialog past the deadline.
    const nowSec = Math.floor(Date.now() / 1000);
    if (Number(blob.deadline) < nowSec) {
      setLinkPreview(null);
      setLinkStatus('error');
      setLinkError('This link expired while it was open. Generate a fresh one.');
      return;
    }

    try {
      setLinkError(null);
      setLinkStatus('linking');
      setLinkTxHash(null);
      if (walletChainId !== agentChainId) {
        await switchChainAsync({ chainId: agentChainId });
      }
      const hash = await writeContractAsync({
        address: adapterAddress,
        chainId: agentChainId,
        abi: BOOA_ADAPTER_ABI,
        functionName: 'setAgentWallet',
        args: [BigInt(agentTokenId), blob.wallet, BigInt(blob.deadline), blob.signature],
      });
      setLinkTxHash(hash);
      const client = getPublicClient(wagmiConfig, { chainId: agentChainId }) || publicClient;
      if (client) await client.waitForTransactionReceipt({ hash });
      setAgentWalletState(blob.wallet.toLowerCase());
      setLinkStatus('success');
      setLinkPreview(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Linking failed';
      if (msg.includes('User rejected') || msg.includes('user rejected') || msg.includes('denied')) {
        setLinkStatus('idle');
        return;
      }
      setLinkError(friendlyError(msg));
      setLinkStatus('error');
    }
  }, [linkPreview, walletChainId, switchChainAsync, writeContractAsync, wagmiConfig, publicClient]);

  const plan = useMemo(
    () => (selectedNFT && !isExistingAgent ? registerPlan(selectedNFT) : null),
    [selectedNFT, isExistingAgent],
  );

  const reset = useCallback(() => {
    clearSelection();
    setRegistryAgentId(null);
    setRegisterTxHash(null);
    setIsModalOpen(false);
  }, [clearSelection]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    if (step === 'complete') reset();
  }, [step, reset]);

  return (
    <BridgeContext.Provider value={{
      nfts, loading, loadMore, hasMore, selectedChain,
      selectedNFT, selectNFT, clearSelection, isExistingAgent, isAdapterBound, configLoading, plan, openedFor,
      agentName, setAgentName, agentDescription, setAgentDescription, agentImage,
      erc8004Services, setErc8004Services,
      selectedSkills, setSelectedSkills, selectedDomains, setSelectedDomains,
      x402Support, setX402Support,
      supportedTrust, setSupportedTrust,
      step, registryAgentId, registerTxHash, error, register, updateAgent, reset,
      isModalOpen, closeModal,
      ogDrift, canSyncToOG, syncToOG,
      agentWallet, linkStatus, linkError, linkTxHash,
      linkPreview, prepareLink, confirmLink, cancelLink,
      pendingLinkBlob, pendingLinkAgentId,
    }}>
      {children}
    </BridgeContext.Provider>
  );
}
