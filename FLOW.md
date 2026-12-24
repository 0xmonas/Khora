╔══════════════════════════════════════════════════════════════════════╗
║                                BOOA                                  ║
║                   User Flows + API Map (Ethereum)                    ║
╚══════════════════════════════════════════════════════════════════════╝

 Updated 2026-12-16. The Shape mint and the AI generator (Create, Import
 and Manual modes, the mint-request route) are retired; see LEGACY at the end.


═══════════════════════════════════════════════════════════════════════
                          WHERE THINGS LIVE
═══════════════════════════════════════════════════════════════════════

 BOOA (ERC-721, 3,333)       Ethereum   0xbc48fD45aAaf6549293056606397D351a100b222
 BOOAStorage (SSTORE2)       Ethereum   0xD6A1ECd2495d1ECf6c200E1D8D6a191BF07Cba96
 Live renderer               Ethereum   0xAd38C8C57A870394A00088Ebd81CEca4CBde0DE7
 Original renderer           Ethereum   0x7Cf376EE7263a78Db2d163775BE322fA7B842C76
 BOOAConfig                  Ethereum   0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F
 BOOAPaint                   Ethereum   0x959d71DebcD8BdD9F8Dc1e77DFBecddF81CA8305
 Adapter8004 (8217 binding)  Ethereum   0xde152AfB7db5373F34876E1499fbD893A82dD336
 ERC-8004 Identity Registry  17 chains  0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
 Origin collection           Shape      0x7aecA981734d133d3f695937508C48483BA6b654

 The live renderer is whatever BOOAEth.renderer() returns. The original
 renderer never changes and always shows the mint art and mint traits.


 ONE SOURCE FOR BOOA DATA: src/lib/server/booa.ts

   live art + traits   BOOAEth.renderer().tokenURI     booa:v1:current:{id}   300 s
   owner               BOOAEth.ownerOf                 (none = still on Shape, home "shape")
   mint art + traits   original renderer tokenURI      booa:v1:mint:{id}      forever
   agent link          awakened index + adapter wallet booa:v1:agent:{id}     120 s
   renderer address    BOOAEth.renderer()              booa:v1:renderer       600 s
   purge               POST /api/refresh-metadata/{id} (holder) clears current + agent

   Served as GET /api/v1/booas/{id} and GET /api/v1/booas/{id}/{file}.
   Also read by booa-image, agent-files, booa-token, agent-chat, agent-lore
   and the Agent Cards page and its share image.


═══════════════════════════════════════════════════════════════════════
                         VISITOR (no wallet)
═══════════════════════════════════════════════════════════════════════

 /                  landing: hero, live stats (/api/stats)
 /booa              collection page: minted / awakened counts, latest 8, FAQ
 /booa/gallery      all 3,333, no wallet needed
                      names   /data/booa-names.json (static file)
                      art     /api/booa-image/{id} (live renderer)
                      sort    newest / oldest, search by ID or name
                      paging  50 at a time, Load More
                      mine    needs a wallet (see HOLDER)
        │
        └─ click a BOOA → token detail
             live traits   /api/v1/booas/{id}
             8004 status   /api/agent-registry/1/{id}
             links         OpenSea + onchainchecker (Shape contract while
                           the token is still on Shape)

 /agent-cards       Agent Cards: search any collection's agents (Adapterscan,
                    read by the browser); a collection opens at
                    /agent-cards/{chain}/{contract} (older ?collection= links
                    still open it) → /agent-cards/{chain}/{contract}/{tokenId}
                    …/card.png is that card drawn by the server (what the
                    agent_card action links to); …/picture is the explorer's
                    picture, fetched when a visitor saves the card or poster;
                    …/opengraph-image is the preview a shared link shows. It and
                    card.png use lib/server/card-picture.
                    poster, scores (8004scan), card to download, share image.
                    Card page rows (lib/server/card-wallets): holder, managed by
                    (delegate.xyz), agent wallet (ERC-8004; warns when set before
                    this holder got the NFT), operating wallet, NFT wallet
                    (Tokenbound, Active = opened). Lists: awake share and NFT
                    wallets from the index (crons: full hourly, new agents each
                    minute, accounts every 10 min; one daily read budget), an
                    open collection's accounts checked live (1 min), floor and
                    listed agents from /api/collection-stats (OpenSea, 1 h).
                    /agents and /agent/{chain}/{id} 308 here.
 /booask            BOOASK oracle (see AI)
 /studio            tools (see STUDIO)
 /docs              docs site, source src/app/docs/content.ts
 /blog              2 posts, source src/app/blog/posts.ts
 /mint, /booa/mint  308 → /booa/gallery (mint closed at 3,333)


═══════════════════════════════════════════════════════════════════════
                       HOLDER: CONNECT + SIGN IN
═══════════════════════════════════════════════════════════════════════

 Header: BOOA · Migrate · Studio ............ My BOOAs · Connect

 Sign in (SIWE):
   GET /api/auth/nonce → wallet signs → POST /api/auth/verify
   (EOA signatures recovered offline, smart accounts checked over RPC)
   → iron-session cookie → GET /api/auth/session · POST /api/auth/logout

 Owned BOOAs:
   GET /api/fetch-nfts?address=…&chain=ethereum&contract=BOOA
   one route for My BOOAs, Awaken, AgentBind,
   BOOASK and the gallery's "mine" filter
   GET /api/migration/holdings/{address} adds BOOAs still on Shape
   Both read the owner of every token at one block from the chain
   (Redis booa:owners:v1:{1|360}, at most 15 s old, one refresh at a
   time); the Alchemy indexer answers only when that reading fails.


═══════════════════════════════════════════════════════════════════════
                   HOLDER: MIGRATE (Shape → Ethereum)
═══════════════════════════════════════════════════════════════════════

 /migrate

 1. holdings   GET /api/migration/holdings/{address}
 2. switch     wallet → Shape
 3. approve    Shape BOOA setApprovalForAll(BurnHelper), once
 4. burn       BurnHelper.batchBurn(ids) on Shape
 5. tickets    POST /api/migration/tickets/{address}
               the server waits for Shape confirmations, checks every burn
               on chain, then signs one claim ticket per token, bound to
               that address (the burn index says which block the burn is
               in and the event is read again from the chain at that block;
               asking about tokens the address did not burn costs nothing
               more, and a read that fails is retried, never guessed)
 6. switch     wallet → Ethereum
 7. claim      BOOAEth.claim(ids, signatures) gives the same token IDs on
               Ethereum
 8. done

 Burned but not claimed: GET /api/migration/pending/{address} lists them
 and the panel picks up at step 5. Progress: GET /api/migration/status.


═══════════════════════════════════════════════════════════════════════
                            HOLDER: AWAKEN
═══════════════════════════════════════════════════════════════════════

 /studio/awaken

 pick a BOOA → switch to Ethereum →
 GET /api/awakened/check?tokenId={id}: was it awakened as of a chain
   head read in the last 10 s? The adapter would accept a second register
   and mint a second agent, so nothing is sent until this answers "no".
   It cannot see a register still in the mempool, or one mined while the
   wallet prompt is open. AgentBind runs the same check for a BOOA →
 adapter.register(ERC721, BOOA, tokenId, agentURI)
   • the registry mints a new 8004 agent, owned by the adapter
   • whoever holds the NFT controls the agent; a sale moves control,
     nothing to transfer
   • agentURI is a data URI written once at awaken; its image is
     https://booa.app/api/booa-image/{id}, so the picture follows
     recolors and paint while the text stays as awakened
 → awakened index (Redis awakened:index:v2:1)
 → /api/awakened, /api/agent-registry/1/{id}, /api/v1/booas/{id}

 The BOOA already has an 8004 agent registered straight on the registry?
 It stays wallet-owned: the adapter has no call that takes over an
 existing agent. Awaken registers a new one; the older agent can still
 be edited from AgentBind → Agents.


═══════════════════════════════════════════════════════════════════════
                           HOLDER: MY BOOAs
═══════════════════════════════════════════════════════════════════════

 /studio/my-booas

 Grid drawn in the browser from chain data (bitmap + config + paint),
 byte-equal to the live renderer. Awakened BOOAs are listed first.
 ?token={id} opens a BOOA in Configure; ?token={id}&awakened=1 (after
 Awaken) and the old ?highlight= read the awakened list fresh
 (/api/awakened?fresh=1: one fresh scan per IP per 20 s and 6 per chain
 per minute, otherwise the cached list). A BOOA awakened in this browser
 session is also remembered locally, so it shows as awakened and is not
 offered again while the list catches up.

 One BOOA at a time: the art and its links (OpenSea, Checker, 8004scan,
 Adapter) and an Agent card on the left; Profile, Configure and Export
 on the right. The Agent card is the old My Agents tile (see below).

 Configure (awakened BOOAs only, current holder only, gas only):
   palette (11 palettes, fold to 2/4/8 tones) · background · paint
   background pixels · vibe (200 chars) · personality, boundaries,
   skills, domains (replace or add to the mint values)
   → BOOAConfig / BOOAPaint on Ethereum → live renderer shows it
   → POST /api/refresh-metadata/{id}: OpenSea + Alchemy re-read the
     token, our cache is purged

 Settings follow the holder. After a sale the BOOA shows the original
 until the new holder restores the settings or sets their own.
 Restore original loads the mint look and words into the editor; saving
 it is one transaction. Agent files download from here
 (live identity).


═══════════════════════════════════════════════════════════════════════
                  HOLDER: AGENT CARD + AGENT WALLET
═══════════════════════════════════════════════════════════════════════

 /studio/my-booas, Agent card (/studio/my-agents redirects here)

 agentId, awakened date, verified, agent wallet, services and skills
 from GET /api/agent-registry/1/{id}; Chat (/studio/agent-chat?token=),
 Card (/agent-cards/mainnet/{BOOA contract}/{id}), AgentBind
   not awakened              → Awaken (/studio/awaken?token={id})
   wallet set by an earlier
   holder (walletStale)      → warning + Relink

 Link the agent wallet:
   the agent signs an EIP-712 consent with its own wallet
   → it hands you booa.app/agentbind?link=… (the current template
     still prints booa.app/bridge?link=…, which 308s to it)
   → open it with the holder wallet → Agents → Runtime wallet → confirm
   → adapter.setAgentWallet
   → /api/agent-registry/1/{id} shows agentWallet

 8004scan's Set Agent Wallet and Transfer Ownership revert for awakened
 agents, because the adapter owns the 8004 token.


═══════════════════════════════════════════════════════════════════════
                         HOLDER: AGENT CONSOLE
═══════════════════════════════════════════════════════════════════════

 /studio/agent-console

 Closed until the next Hermes template version: the page says so and the
 Studio card is marked CLOSED. Running instances keep Telegram and their
 own dashboard.


═══════════════════════════════════════════════════════════════════════
                           ANY NFT: BRIDGE
═══════════════════════════════════════════════════════════════════════

 /agentbind (also a Studio card; /bridge 308s here)

 1. select     Chain picker switches the wallet's chain (as the header does)
               NFTs tab: collections first (/api/fetch-collections on any
               of the 17 chains), then one collection's NFTs
               (/api/fetch-nfts with contract=); an opened collection
               shows Agent Cards' header (/api/collection-info)
               tiles whose metadata is on chain show /api/nft-image
               Agents tab: /api/discover-agents (existing 8004 agents)
               an NFT that already has a bound agent opens that agent
               (BOOA: /api/awakened/check; other collections: the
               browser asks adapterscan.com, confirmed with
               adapter.bindingOf)
 2. configure  name and persona in the strip (metadata written on chain
               is read from the contract: /api/nft-token); Details: the
               NFT (read only), services (a web link to its Agent Card
               by default), OASF skills and domains, x402, trust
 3. sign       new agent       adapter.register(ERC721, NFT, tokenId,
                               agentURI) on the NFT's own chain, where
                               the adapter is deployed (Ethereum, Base,
                               Robinhood Chain). On the other chains,
                               and for ERC-1155 tokens, AgentBind says why
                               it cannot register. The bound-agent check
                               runs again first; no answer, nothing sent
               existing agent  registry.setAgentURI(agentId, agentURI)
                               (POST /api/fetch-agent pre-fills it)
               runtime wallet  adapter.setAgentWallet (EIP-712 consent)
 4. done       agentId from the Registered event

 agentURI is data:application/json;base64, at most 100 KB; large images
 are downscaled first.


═══════════════════════════════════════════════════════════════════════
                         AGENTS + DEVELOPERS
═══════════════════════════════════════════════════════════════════════

 /connect             how to add the connector to each AI app, and the two
                      sentences to say; its steps live in lib/connect-apps.ts
 /skills/SKILL.md     the one skill an agent installs (name "booa"): connect
                      to a BOOA, read, sign in, prepare; references beside it
 /llms.txt            full public API reference
 /skills/references/  security rules (load first), connect, actions, wallets,
                      access, agentbind, one guide a wallet tool

 GET /api/v1/booas/{id}
     live identity, attributes, owner, home, mint identity, agent link
     (agentId, agentWallet, walletStale), image and file links
 GET /api/v1/booas/{id}/{file}
     image.svg (?variant=original), soul.md, identity.md, agent.json,
     erc8004.json, openclaw.zip
 GET /api/v1/booas/{id}/history
     every Paint and Look change (save, clear, moderation) with who sent
     it, decoded from BOOAPaint and BOOAConfig events read through
     Etherscan (ETHERSCAN_API_KEY; Alchemy free tier caps eth_getLogs at
     10 blocks)
 GET /api/v1/booas/{id}/rewind
     Rewind: every picture the BOOA has had, oldest first, as 64x64
     pixels. The original, then the picture at the block of each change
     that altered it (tokenURI read at that block, so it needs a node
     with old state: Alchemy). Each past picture is read once and kept;
     the answer is kept 10 minutes. Nothing from before a moderation
     flag is read or shown. 15,000 fresh builds a day site-wide, then
     503. Shown in the BOOA's detail panel (gallery and My BOOAs).
 GET /api/v1/booas/{id}/agents
     every agent record of a BOOA: all agents bound to it through the
     adapter (the newest is the current one) and the older wallet-owned
     registrations saved through booa.app on any of the 17 chains, each
     re-read from the chain; `unchecked` lists chains that could not be
     read, `complete` is false while the bound list is still being read
 GET /api/agent-files/1/{id}[/file]
     older path, same source; the Hermes template reads this one
 GET /api/agent-registry/1/{id}
     registration, verified, bound, controller, agentWallet,
     agentWalletStale


═══════════════════════════════════════════════════════════════════════
                               AI
═══════════════════════════════════════════════════════════════════════

 Budget        every site-key Gemini call goes through generate() in
               src/lib/server/gemini.ts: site cap $10/day, $20/week,
               $50/month for all tools together, plus a cap per tool
               (chat, lore, booask, paint) that defaults to the site cap and can
               only be lower (AI_BUDGET_<TOOL>_<PERIOD>_USD); UTC, Redis
               ai:spend:{site|tool}:{d,w,m}:*; worst case reserved before
               the call, real cost settled after; over any cap the tool
               answers 503 and points to the user's own key

 AI paint      /studio/my-booas, Look → Paint → AI → POST /api/paint-ai
               signed in + holds an awakened BOOA; gemini-nano-banana-3
               edits a render of the current look, holes inside the
               silhouette marked in magenta to be filled as part of the
               character; the reply is snapped to
               the 64x64 grid and the palette; a new backdrop becomes the
               background colour (free), the rest becomes paint on
               background pixels, gaps inside the outline first, trimmed to
               the paint cap; it lands as unsaved changes
               one free edit per BOOA ever (Redis paint-ai:free:{id}, claimed
               with SET NX, given back on a failure or, up to twice, when
               nothing usable came back), at most 5 free attempts per BOOA
               per day; after that the user's own Gemini
               key (x-gemini-key, never stored on the server), unlimited
               every request logs one "paint-ai" line (outcome, ms per
               step, px, tokens) and adds to Redis paint-ai:metrics:{day}
               (90 days); attempts that did not work are also kept with
               Google's reason in Redis paint-ai:failures (last 200, no
               wallet or prompt); npx tsx --env-file=.env
               scripts/paint-ai-report.ts

 Agent Chat    /studio/agent-chat → POST /api/agent-chat
               signed in + owns the BOOA; Gemini (GEMINI_CHAT_MODEL,
               default gemini-3.5-flash-lite); 10 messages/day/wallet,
               5,000/day global, own Gemini key (x-gemini-key, never
               stored) skips the quota; injection filter with lockout;
               history only in the browser

 Agent Lore    /studio/agent-lore → POST /api/agent-lore/describe
               Gemini, origin allowlist

 BOOASK        /booask → POST /api/booask (public, no wallet)
               Gemini function calling, max 6 rounds and 8 tool calls
               30 questions/day/IP, 5,000/day global, own key 200/day/IP
               tools: getAgentByToken, getBooaTraits, getReputation,
               getCollectionStats, getOpenSeaListing, getRecentSales,
               getHolderBooas, getAwakenedAgents, searchBooaDocs (docs,
               blog, SKILL.md, security rules, privacy, terms)


═══════════════════════════════════════════════════════════════════════
                               STUDIO
═══════════════════════════════════════════════════════════════════════

 /studio, 12 tools, each with a 32x32 C64 pixel logo (public/studio/*.svg);
 the list is lib/studio-tools.ts, which the `studio` action also serves.
 Pixel Forge and Spriteworks were removed 2026-12-20.

   Awaken · My BOOAs · AgentBind · BOOASK · Agent Cards
   Writers Room · BOOASCII · Img2Booa
   Banner Builder · Agent Chat · Agent Lore · Persona Quiz

 Banner Builder draws in the browser: the wallet's BOOAs come from
 /api/fetch-nfts (Ethereum), each picture from /api/booa-image/{id}.

 Community tools open through a modal with the creator credit and a
 "not maintained by BOOA" note: Banner & DJ Club Studio, Moltbooa Lab,
 BOOA Skill Synergy, BOOAS WANTED.


═══════════════════════════════════════════════════════════════════════
                       RATE LIMITS + SPEND CAPS
═══════════════════════════════════════════════════════════════════════

 Middleware, every /api/* and /_next/image, per IP (Upstash sliding window):
   GET 60/min · other methods 30/min · /api/booa-image + /_next/image 240/min
 heavyLimiter 10/min: img2boa, migration tickets
 AI daily caps: see AI above
 x-siwe-* request headers are stripped on entry and set again only after
 the session is verified


═══════════════════════════════════════════════════════════════════════
                           API MAP (57 routes)
═══════════════════════════════════════════════════════════════════════

 BOOA data (single source)
   GET   /api/v1/booas/{id}                     identity, owner, agent link
   GET   /api/v1/booas/{id}/{file}              files + image.svg
   GET   /api/v1/booas/{id}/history             Paint and Look changes, who sent them
   GET   /api/v1/booas/{id}/rewind              Rewind: every picture the BOOA has had, oldest first
   GET   /api/v1/booas/{id}/agents              every agent record of a BOOA, by network
   GET   /api/booa-image/{tokenId}              live SVG, URL inside 8004 records
   GET   /api/agent-files/{chainId}/{tokenId}/… older file path
   GET   /api/booa-token                        older raw ERC-721 metadata
   POST  /api/refresh-metadata/{tokenId}        holder: marketplace refresh + purge

 ERC-8004
   GET   /api/agent-registry/{chainId}/{tokenId}  status; POST is signed in
   GET   /api/awakened                            awakened BOOAs
   GET   /api/awakened/check                      one BOOA, checked up to the chain head
   GET   /api/agent-card                          any agent: card + scores
   GET   /api/agent-card/art                    pictures a listed collection's tokens carry onchain now (Agent Cards list)
   GET   /api/agent-binding                       which NFT an agent is bound to, from the adapter (a card page before the explorer reads a new agent)
   GET   /api/agent-cards/cron/index              cron, hourly: every agent, opened NFT accounts, living supply (Redis)
   GET   /api/agent-cards/cron/new                cron, every minute: agents bound since, added to the index
   GET   /api/agent-cards/cron/accounts           cron, every 10 min: every agent's NFT account checked again
   GET   /api/discover-agents                     agents owned by a wallet
   POST  /api/fetch-agent                         raw registration

 For agents (one list of actions, two ways in; they read and prepare unsigned transactions, never sign or send)
   GET   /api/v1/actions                          every action with the JSON it takes
   POST  /api/v1/actions/{name}                   run one action: read a BOOA, docs, Agent Cards, AgentBind; prepare awaken, access, look, paint
   POST  /api/siwa/nonce                          Sign In With Agent, first half: nonce and message for the agent of an awake BOOA
   POST  /api/siwa/verify                         second half: signature in, thirty-minute receipt out (signer must control the agent)
   POST  /api/mcp                                 the same actions as tools of a remote MCP server, for chat apps

 Wallet + collection
   GET   /api/fetch-nfts                        NFTs in a wallet (BOOA: chain; others: Alchemy)
   GET   /api/fetch-collections                 NFT collections a wallet holds on one chain (Alchemy)
   GET   /api/nft-token                         one NFT's metadata from its contract (AgentBind form; only metadata written on chain)
   GET   /api/nft-image                         the picture an NFT carries on chain (AgentBind tiles; image limit)
   GET   /api/collection-info                   a collection's OpenSea page, as Agent Cards shows it (AgentBind; 40/min site-wide)
   GET   /api/collection-stats                  an Agent Cards collection: awake share, opened NFT accounts, OpenSea floor and listed agents (kept an hour; index collections only)
   GET   /api/gallery                           collection via Alchemy; its art can
                                                lag behind holder edits; booa.app
                                                no longer calls it
   GET   /api/stats                             collection stats

 Migration
   GET   /api/migration/status
   GET   /api/migration/holdings/{address}
   GET   /api/migration/pending/{address}
   POST  /api/migration/tickets/{address}       signed claim tickets

 AI
   POST  /api/agent-chat                        signed in + owner
   POST  /api/agent-lore/describe               signed in
   GET/POST /api/paint-ai                        free-edit status; signed in + holder of an awakened BOOA
   POST  /api/booask                            public, quota

 Tools
   POST  /api/img2boa                           image → BOOA pixel art; signed in

 Auth
   GET   /api/auth/nonce
   POST  /api/auth/verify
   GET   /api/auth/session
   POST  /api/auth/logout

 Writers Room
   GET   /api/writers-room/state
   GET   /api/writers-room/leaderboard
   GET   /api/writers-room/day/{n}
   GET   /api/writers-room/submissions/{n}
   GET/PATCH/DELETE /api/writers-room/submission/{id}
   POST  /api/writers-room/submit
   POST/DELETE /api/writers-room/vote
   POST  /api/writers-room/admin/publish        admin
   POST  /api/writers-room/admin/reset          admin
   POST  /api/writers-room/admin/seed           admin
   GET   /api/writers-room/cron/auto-publish    cron


═══════════════════════════════════════════════════════════════════════
                                LEGACY
═══════════════════════════════════════════════════════════════════════

 Shape mint + AI generator   Create, Import and Manual modes, the
                             mint-request, generate-agent and enrich-agent
                             routes and their quotas: removed 2026-11-15.
                             Mint closed at 3,333.
 Shape V2 contracts          origin chain; tokens leave by burning
                             (see MIGRATE)
 Gasback v2                  a toggle in the Shape contract; the Ethereum
                             contract has none
