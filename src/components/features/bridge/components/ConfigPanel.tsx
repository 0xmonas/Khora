'use client';

import { useState, useEffect } from 'react';
import { Plus, X as XIcon } from 'lucide-react';
import { useBridge } from '../BridgeContext';
import { OASF_SKILLS, OASF_DOMAINS } from '@/lib/oasf-taxonomy';
import type { SupportedChain } from '@/types/agent';
import { CHAIN_CONFIG } from '@/types/agent';
import type { AgentService } from '@/types/agent';
import { getAdapterAddress } from '@/lib/contracts/booa-adapter';
import { AgentBindingCard } from '@/components/features/AgentBindingCard';
import { PickList, type PickCategory } from '@/components/features/PickList';
import { getExplorerUrl } from '@/utils/constants/explorers';
import { CARD_CHAINS } from '@/lib/agent-cards';
import { Picker } from '@/components/features/agent-cards/ListParts';

const font = { fontFamily: 'var(--font-departure-mono)' };

const SERVICE_TYPES = ['web', 'A2A', 'MCP', 'OASF', 'ENS', 'DID', 'email'] as const;
const TRUST_OPTIONS = ['reputation', 'crypto-economic', 'tee-attestation'] as const;

const SERVICE_PLACEHOLDERS: Record<string, string> = {
  web: 'https://myagent.com/',
  A2A: 'https://agent.example/.well-known/agent-card.json',
  MCP: 'https://mcp.myagent.com/',
  OASF: 'ipfs://{cid}',
  ENS: 'myagent.eth',
  DID: 'did:method:identifier',
  email: 'agent@example.com',
};

const SKILL_CATS: PickCategory[] = OASF_SKILLS.map((c) => ({ label: c.label, items: c.items.map((i) => i.label) }));
const DOMAIN_CATS: PickCategory[] = OASF_DOMAINS.map((c) => ({ label: c.label, items: c.items.map((i) => i.label) }));

function isValidEndpoint(type: string, endpoint: string): boolean {
  if (!endpoint.trim()) return false;
  if (type === 'ENS') return /^[a-zA-Z0-9-]+\.eth$/.test(endpoint.trim());
  if (type === 'DID') return endpoint.trim().startsWith('did:');
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endpoint.trim());
  try { new URL(endpoint.trim()); return true; } catch { return false; }
}

const field = 'w-full text-[11px] px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-transparent text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-neutral-400 dark:focus:border-neutral-600';
const action = 'w-full text-[11px] px-4 py-2 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black hover:opacity-90 disabled:opacity-30 transition-opacity uppercase tracking-wider';
const pill = (on: boolean) =>
  `text-[10px] px-2 py-0.5 rounded-md border transition-colors ${
    on
      ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-black border-neutral-900 dark:border-neutral-100'
      : 'border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:border-neutral-400 dark:hover:border-neutral-600'
  }`;

/** The same card My BOOAs uses for its pickers: a title, an optional count, then the content. */
function Card({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-md border border-neutral-200 dark:border-neutral-800 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-foreground" style={font}>{title}</span>
        {aside && <span className="text-[10px] text-muted-foreground/60" style={font}>{aside}</span>}
      </div>
      {children}
    </div>
  );
}

/** The agent's own name and persona: the first thing set, so it sits above the details. */
export function AgentFields() {
  const { agentName, setAgentName, agentDescription, setAgentDescription, step, configLoading } = useBridge();
  return (
    <div className={`grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 ${step === 'registering' || configLoading ? 'opacity-50 pointer-events-none' : ''}`}>
      <label className="block space-y-1">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Name</span>
        <input type="text" value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="Agent name" className={field} style={font} />
      </label>
      <label className="block space-y-1">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground" style={font}>Persona</span>
        <textarea value={agentDescription} onChange={(e) => setAgentDescription(e.target.value)}
          placeholder="Who this agent is: its character, its voice, what it does."
          rows={2} className={`${field} resize-y leading-relaxed`} style={font} />
      </label>
    </div>
  );
}

/** The details of an agent's card, shown inside the strip of the picked NFT or agent. */
export function ConfigPanel() {
  const {
    selectedNFT, isExistingAgent, isAdapterBound, configLoading, nftCollection, card,
    ogDrift, canSyncToOG, syncToOG,
    agentWallet, linkStatus, linkError, linkTxHash, prepareLink, pendingLinkBlob,
    erc8004Services, setErc8004Services,
    selectedSkills, setSelectedSkills,
    selectedDomains, setSelectedDomains,
    x402Support, setX402Support,
    supportedTrust, setSupportedTrust,
    step,
  } = useBridge();

  const [walletBlob, setWalletBlob] = useState('');
  useEffect(() => {
    if (pendingLinkBlob) setWalletBlob(pendingLinkBlob);
  }, [pendingLinkBlob]);

  if (!selectedNFT) return null;

  const isBusy = step === 'registering';
  const agentChainId = CHAIN_CONFIG[selectedNFT.chain as SupportedChain]?.chainId;
  const adapterAddress = agentChainId ? getAdapterAddress(agentChainId) : null;
  const bound = isExistingAgent && isAdapterBound;
  // The NFT the agent belongs to: the picked one, or for an agent, the one its registration names
  const nft = isExistingAgent
    ? card && { collection: '', tokenId: card.tokenId, contract: card.contract, chain: CARD_CHAINS[card.chain].name }
    : { collection: nftCollection || selectedNFT.collection, tokenId: selectedNFT.tokenId, contract: selectedNFT.contractAddress, chain: CHAIN_CONFIG[selectedNFT.chain as SupportedChain]?.name ?? selectedNFT.chain };

  const addService = () => {
    setErc8004Services([...erc8004Services, { name: 'web', endpoint: '', version: '1' }]);
  };
  const removeService = (idx: number) => {
    setErc8004Services(erc8004Services.filter((_, i) => i !== idx));
  };
  const updateService = (idx: number, patch: Partial<AgentService>) => {
    setErc8004Services(erc8004Services.map((s, i) => i === idx ? { ...s, ...patch } : s));
  };
  const toggleTrust = (t: string) => {
    setSupportedTrust(supportedTrust.includes(t) ? supportedTrust.filter(v => v !== t) : [...supportedTrust, t]);
  };

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isBusy || configLoading ? 'opacity-50 pointer-events-none' : ''}`}>
      {nft && (
        <Card title="NFT" aside="read from the chain">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]" style={font}>
            {nft.collection && <><dt className="text-muted-foreground">Collection</dt><dd className="text-foreground truncate text-right">{nft.collection}</dd></>}
            <dt className="text-muted-foreground">Token</dt><dd className="text-foreground truncate text-right">#{nft.tokenId}</dd>
            <dt className="text-muted-foreground">Contract</dt><dd className="text-foreground truncate text-right" title={nft.contract}>{nft.contract.slice(0, 6)}…{nft.contract.slice(-4)}</dd>
            <dt className="text-muted-foreground">Chain</dt><dd className="text-foreground truncate text-right">{nft.chain}</dd>
          </dl>
          <p className="text-[10px] text-muted-foreground/60 leading-relaxed" style={font}>
            The agent is bound to this NFT. These details come from its contract and cannot be changed here.
          </p>
        </Card>
      )}


      <Card title="Services" aside={`${erc8004Services.length} added`}>
        {erc8004Services.length === 0 && (
          <p className="text-[10px] text-muted-foreground/60 leading-relaxed" style={font}>
            Where the agent can be reached: a website, an A2A or MCP endpoint, an ENS name. Optional.
          </p>
        )}
        {erc8004Services.map((svc, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex items-center gap-1">
              {/* An agent read from the chain can carry a service type that is not in the list: it stays a choice */}
              <Picker label="Service type" value={svc.name} onChange={(name) => updateService(idx, { name })}
                options={[...SERVICE_TYPES, ...(SERVICE_TYPES.includes(svc.name as (typeof SERVICE_TYPES)[number]) ? [] : [svc.name])].map((t) => ({ value: t, label: t }))}
                className={`${field} !w-[76px] shrink-0 bg-background`} />
              <input
                type="text"
                value={svc.endpoint}
                onChange={(e) => updateService(idx, { endpoint: e.target.value })}
                placeholder={SERVICE_PLACEHOLDERS[svc.name] || 'endpoint'}
                aria-label="Service endpoint"
                className={`${field} min-w-0 ${svc.endpoint && !isValidEndpoint(svc.name, svc.endpoint) ? '!border-red-500/50' : ''}`}
                style={font}
              />
              <button type="button" onClick={() => removeService(idx)} aria-label="Remove service"
                className="shrink-0 p-1.5 rounded-md text-muted-foreground/60 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
                <XIcon className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-1 pl-[80px] pr-[30px]">
              <span className="text-[10px] text-muted-foreground/60 shrink-0" style={font}>ver</span>
              <input
                type="text"
                value={svc.version || ''}
                onChange={(e) => updateService(idx, { version: e.target.value || undefined })}
                placeholder="e.g. 0.3.0"
                aria-label="Service version"
                className={field}
                style={font}
              />
            </div>
          </div>
        ))}
        <button type="button" onClick={addService}
          className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-muted-foreground hover:text-foreground hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors" style={font}>
          <Plus className="w-3 h-3" /> Add service
        </button>
      </Card>

      <PickList title="Skills (OASF)" cats={SKILL_CATS} picked={selectedSkills} onChange={setSelectedSkills} allowCustom />
      <PickList title="Domains (OASF)" cats={DOMAIN_CATS} picked={selectedDomains} onChange={setSelectedDomains} allowCustom />

      <Card title="Payment and trust">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] text-muted-foreground" style={font}>x402 payment</span>
          <div className="flex gap-1">
            {[false, true].map((val) => (
              <button key={String(val)} type="button" onClick={() => setX402Support(val)} aria-pressed={x402Support === val}
                className={pill(x402Support === val)} style={font}>
                {val ? 'on' : 'off'}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="text-[10px] text-muted-foreground" style={font}>Supported trust</span>
          <div className="flex flex-wrap gap-1">
            {TRUST_OPTIONS.map((t) => (
              <button key={t} type="button" onClick={() => toggleTrust(t)} aria-pressed={supportedTrust.includes(t)}
                className={pill(supportedTrust.includes(t))} style={font}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {bound && adapterAddress && agentChainId && (
        <AgentBindingCard agentId={parseInt(selectedNFT.tokenId)} bindingContract={adapterAddress} chainId={agentChainId} />
      )}

      {/* Link runtime (agent) wallet — adapter.setAgentWallet */}
      {bound && !configLoading && (
        <Card title="Agent wallet" aside={agentWallet ? `${agentWallet.slice(0, 6)}…${agentWallet.slice(-4)}` : 'not set'}>
          {!agentWallet && (
            <p className="text-[10px] text-muted-foreground/60 leading-relaxed" style={font}>
              Paste the link code from the agent runtime that holds this wallet. A bare address
              cannot be set: the contract needs the wallet&apos;s own signature, and the link code is
              that address and signature packed together.
            </p>
          )}
          {linkStatus === 'success' ? (
            <p className="text-[11px] text-green-600 dark:text-green-500" style={font}>Agent wallet set onchain</p>
          ) : (
            <>
              {pendingLinkBlob && (
                <p className="text-[10px] text-muted-foreground leading-relaxed" style={font}>
                  A link code was loaded from the URL. Review the wallet address it binds on the next screen before approving.
                </p>
              )}
              <textarea
                value={walletBlob}
                onChange={(e) => setWalletBlob(e.target.value)}
                placeholder="Paste link code"
                aria-label="Agent wallet link code"
                rows={2}
                className={`${field} resize-none break-all`}
                style={font}
              />
              {linkError && <p className="text-[10px] text-red-400 leading-relaxed" style={font}>{linkError}</p>}
              <button type="button" onClick={() => prepareLink(walletBlob)} disabled={!walletBlob.trim() || linkStatus === 'linking'}
                className={action} style={font}>
                {linkStatus === 'linking' ? 'Linking' : agentWallet ? 'Review and change agent wallet' : 'Review agent wallet'}
              </button>
            </>
          )}
          {linkTxHash && (
            <a href={getExplorerUrl(agentChainId ?? 0, linkTxHash)} target="_blank" rel="noopener noreferrer"
              className="block text-[10px] text-muted-foreground hover:text-foreground transition-colors" style={font}>
              View transaction ↗
            </a>
          )}
        </Card>
      )}

      {isExistingAgent && !isAdapterBound && !configLoading && (
        <Card title="Agent wallet">
          <p className="text-[10px] text-muted-foreground/60 leading-relaxed" style={font}>
            A separate wallet for the agent itself (SIWA, x402, onchain actions) is set on{' '}
            <a href="https://8004scan.io/my-agents" target="_blank" rel="noreferrer"
              className="text-foreground underline underline-offset-2 hover:opacity-70 transition-opacity">
              8004scan.io/my-agents
            </a>
            .
          </p>
        </Card>
      )}

      {isExistingAgent && canSyncToOG && !configLoading && (
        <Card title="BOOA traits" aside={ogDrift ? 'differs' : 'in sync'}>
          <p className={`text-[10px] leading-relaxed ${ogDrift ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground/60'}`} style={font}>
            {ogDrift
              ? 'The agent’s details differ from this BOOA’s onchain traits.'
              : 'The agent’s details match this BOOA’s onchain traits.'}
          </p>
          <button type="button" onClick={syncToOG} disabled={isBusy} className={action} style={font}>
            {isBusy ? 'Syncing' : 'Sync details to the NFT'}
          </button>
        </Card>
      )}
    </div>
  );
}
