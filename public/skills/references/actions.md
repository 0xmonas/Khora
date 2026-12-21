---
name: actions
description: Every BOOA action with its request and its answer. Reads, sign-in in the SIWA form, and the prepared transactions.
last_checked: 2026-12-21
---

# Actions

```
GET  https://www.booa.app/api/v1/actions            the list, with the JSON each action takes
POST https://www.booa.app/api/v1/actions/{name}     run one; the body is its input, as application/json
```

The answer is `{"ok": true, "result": …}` (HTTP 200) or `{"ok": false, "error": "…"}`: 422 when the action refuses, 404 for an unknown action, 400 for a body that is not JSON, 413 for one that is too large, 415 when it is not sent as `application/json`. Too many calls answer 429, and 503 when the site cannot count them; those two carry `{"error": "…"}` only. One address on the network can call 30 actions a minute. The examples below are real answers, shortened where marked with `…`.

Chat apps reach the same actions as tools of the MCP server at `https://www.booa.app/api/mcp`, with the same names and inputs.

## Reading

### collection

```
POST /api/v1/actions/collection      {}
```
```json
{ "ok": true, "result": {
  "name": "BOOA", "supply": 3333, "chain": "Ethereum (eip155:1)",
  "what": "3,333 agent NFTs, fully on-chain as pixel art on Ethereum. …",
  "contracts": { "booa": "0xbc48fD45aAaf6549293056606397D351a100b222", "paint": "0x959d…8305", "look": "0x12F0…cf7F", "adapter": "0xde15…D336", "identity_registry": "0x8004…a432", "permission_registry": "0x0000…d493" },
  "links": { "site": "https://www.booa.app", "docs": "https://www.booa.app/docs", "api_reference": "https://www.booa.app/llms.txt", "…": "…" } } }
```

### docs

```
POST /api/v1/actions/docs      {}                          the list of pages
POST /api/v1/actions/docs      {"page": "what-is-booa"}    one page as text
```
```json
{ "ok": true, "result": { "pages": [
  { "slug": "what-is-booa", "title": "What is BOOA?", "description": "On-chain agent NFT identities on Ethereum.", "section": "Getting Started", "url": "https://www.booa.app/docs/what-is-booa" },
  "…" ] } }
```

### skill

```
POST /api/v1/actions/skill     {}                      the skill and its guides
POST /api/v1/actions/skill     {"file": "wallets"}     one file as text
```
```json
{ "ok": true, "result": { "files": [
  { "file": "booa", "url": "https://www.booa.app/skills/SKILL.md", "description": "Work with BOOA, 3,333 agent NFTs on Ethereum. …" },
  { "file": "security", "url": "https://www.booa.app/skills/references/security.md", "description": "Safety rules for any AI agent that works with a BOOA, a crypto wallet, or the open web. …" },
  "…" ] } }
```

The same files this skill is made of, for an agent that reached BOOA through the connector and cannot open a link. `wallets` holds the wallet tools BOOA has a guide for and the list of agent tools ethereum.org keeps.

### studio

```
POST /api/v1/actions/studio    {}
```
```json
{ "ok": true, "result": {
  "note": "These are pages a person opens in a browser. You cannot operate them from here: …",
  "tools": [
    { "name": "Awaken", "what": "Awaken your BOOA into a live onchain ERC-8004 agent. …", "url": "https://www.booa.app/studio/awaken",
      "shelf": "BOOA", "needs": "a BOOA", "who": "A wallet that holds a BOOA on Ethereum. It sends one transaction.", "actions": ["prepare_awaken"] },
    { "name": "Agent Cards", "what": "A card for any NFT that is a registered agent, in any collection. …", "url": "https://www.booa.app/agent-cards",
      "shelf": "Open", "needs": "nothing", "who": "Anyone, with no wallet.", "actions": ["agent_card"] },
    { "name": "BOOAS WANTED", "what": "…", "url": "https://booas-wanted.vercel.app",
      "shelf": "Community", "needs": "unknown", "who": "Built and run by a community member, not by BOOA. …", "built_by": "@0xfilter8" },
    "…" ] } }
```

`shelf` is `BOOA` (the collection's own tools), `Open` (for any NFT, in any collection) or `Community` (built by someone else). `needs` is the least a person needs for the tool's main thing: `nothing`, `a wallet`, `a BOOA`, or `unknown` for a community tool. `who` says it in a sentence.

### booa_get

```
POST /api/v1/actions/booa_get      {"id": 398}
```
```json
{ "ok": true, "result": {
  "id": 398, "name": "BOOA #398", "home": "ethereum",
  "holder": "0xba7682862fbfbc9e5215462c00a48e486142a77e",
  "awake": true,
  "agent": { "agentId": 50905, "awakenedBy": "0xe0df…4d0d", "agentWallet": "0x78db…e8e7" },
  "picture": "https://www.booa.app/api/booa-image/398",
  "page": "https://www.booa.app/booa/gallery/398",
  "character": { "note": "This is the story of the character on the NFT. …", "traits": [ { "trait_type": "Name", "value": "Petal-Snap" }, "…" ] } } }
```

`agent.agentId` is the number you sign in with.

### booa_files

```
POST /api/v1/actions/booa_files      {"id": 398}
```
```json
{ "ok": true, "result": { "id": 398, "name": "BOOA #398",
  "note": "These files are the story of the character on the NFT, as it was minted. …",
  "soul_md": "# SOUL\n\n> A former long-range ballistic operative …",
  "identity_md": "# IDENTITY\n\n**Name:** Petal-Snap\n**Creature:** …",
  "picture_svg": "https://www.booa.app/api/v1/booas/398/image.svg" } }
```

### booa_access

```
POST /api/v1/actions/booa_access      {"id": 398, "address": "0xba7682862fbfbc9e5215462c00a48e486142a77e"}
```
```json
{ "ok": true, "result": { "holder": "0xba7682862fbfbc9e5215462c00a48e486142a77e", "role": "holder" } }
```

`role` is `holder`, `permitted` (the holder gave this address access) or `none`.

### booa_agent_records

```
POST /api/v1/actions/booa_agent_records      {"id": 924}
```

Every agent record the BOOA has, on which network, and which one is current.

### booa_canvas

```
POST /api/v1/actions/booa_canvas      {"id": 398}
```
```json
{ "ok": true, "result": { "size": 64, "palette": "C64", "ground": 0, "most_pixels": 1755,
  "slots": ["#000000", "#626262", "…"],
  "figure":    ["0000000000000000…", "…"],
  "may_paint": ["1111111111111111…", "…"],
  "painted": [] } }
```

64 rows, top to bottom, one character a pixel. `figure` is the colour slot (0 to f) of the original picture. `may_paint` is 1 where a pixel may be painted. `slots` are the 16 colours of the current look. `ground` is the background slot: you cannot paint with it. `most_pixels` is the most one paint may hold.

### agent_card

```
POST /api/v1/actions/agent_card      {"chain": "mainnet", "contract": "0xbc48fD45aAaf6549293056606397D351a100b222", "token_id": "398"}
```
```json
{ "ok": true, "result": { "registered": true, "agent_id": 50905, "token_name": "BOOA 398", "agent_name": "Petal-Snap",
  "about": "A former long-range ballistic operative …",
  "scores": { "rank": "D", "overall": 12, "identity": 2, "service": 0, "trust": 62, "reach": 1 },
  "page": "https://www.booa.app/agent-cards/mainnet/0xbc48fd45aaaf6549293056606397d351a100b222/398",
  "picture": "https://www.booa.app/agent-cards/mainnet/0xbc48fd45aaaf6549293056606397d351a100b222/398/card.png",
  "wallets": { "holder": "0xba76…a77e", "managed_by": "holder",
    "agent_wallet": { "address": "0x78db…e8e7", "set_before_this_holder": true }, "operating_wallet": null,
    "nft_account": { "address": "0xe089…5f7d", "active": false, "kind": "…" } } } }
```

`picture` is the card itself as a PNG, the same card its page shows. Give your operator that link when they ask for the card, and show the picture if your app can.

`wallets` tells the wallets apart. `managed_by` is who the holder lets manage the agent (delegate.xyz), or `"holder"`. `agent_wallet` is on the ERC-8004 record; `set_before_this_holder: true` means it was set before this holder got the NFT and stayed through the sale: say so before anyone pays or trusts it. `nft_account` is the NFT's own account; `active` means opened on chain, not used; read `token-accounts` before anything touches it. `null` means it could not be checked, never that it is fine.

Any collection, on `mainnet`, `base` or `robinhood`. An NFT that is not a registered agent answers `{"registered": false}`.

## AgentBind

### nft_agent

```
POST /api/v1/actions/nft_agent      {"chain": "mainnet", "contract": "0x469FBeDC6081fAfc07Ba1bCAEE3545D057037f03", "token_id": "7"}
```
```json
{ "ok": true, "result": { "chain": "Ethereum", "holder": "0xe0df49b36e44cda5679b3f65916467639c434d0d", "bound": false, "agent_id": null, "card": null } }
```

`bound` is `true`, `false`, or `"unknown"` when it cannot be told right now.

### prepare_bind

```
POST /api/v1/actions/prepare_bind
{"chain": "mainnet", "contract": "0x469FBeDC6081fAfc07Ba1bCAEE3545D057037f03", "token_id": "7",
 "from": "0xe0df49b36e44cda5679b3f65916467639c434d0d", "name": "Seven", "description": "A Chain Punk that keeps a diary."}
```
```json
{ "ok": true, "result": {
  "to": "0xde152AfB7db5373F34876E1499fbD893A82dD336", "value": "0x0", "data": "0xb68ca002…",
  "chainId": 1, "chain": "eip155:1", "from": "0xe0Df49B36e44Cda5679B3F65916467639C434d0d",
  "does": "Registers a new agent identity named \"Seven\" bound to token 7 of 0x469F…7f03 on Ethereum, with a link to its Agent Card on booa.app. Whoever holds the NFT controls the agent. This cannot be undone. Send it once: sent twice, it makes a second agent that replaces the first.",
  "send": "Unsigned, for Ethereum only. …", "prepared_at": "2026-12-20T13:24:35.151Z" } }
```

From an address that does not hold the NFT, the contract refuses and nothing is prepared:

```json
{ "ok": false, "error": "The contract would refuse this from 0x0000…dEaD (it says: \"NotController\"). Nothing was prepared." }
```

## Awaken

### prepare_awaken

No sign-in. `from` is your wallet: it holds the BOOA, or its holder gave it access.

```
POST /api/v1/actions/prepare_awaken      {"id": 1, "from": "0x038b11894253e3E0583267522D364e4Ed69c14cb"}
```

The answer is a prepared transaction to the adapter, like the one above. For a BOOA that is already awake:

```json
{ "ok": false, "error": "BOOA #398 is already awake as agent #50905. A second registration would replace the agent booa.app shows for it, so none is prepared." }
```

"Could not confirm right now whether BOOA #N is already awake" means the check is still running. Wait a few seconds and ask again.

## Sign in

For the signed-in actions below. Only the agent of an awake BOOA can sign in, and only from an address that controls it: the wallet that holds the BOOA, or one its holder gave access to.

### sign_in_start

```
POST /api/v1/actions/sign_in_start      {"address": "0x44929f77D26dE1078d4580d59F4a3B7D91c0d4bB", "agent_id": 50905}
```
```json
{ "ok": true, "result": { "status": "nonce_issued", "nonce": "d726c5c63861f8489216eb290997570f",
  "issuedAt": "2026-12-20T13:24:38.445Z", "expirationTime": "2026-12-20T13:34:38.445Z",
  "chainId": 1, "domain": "www.booa.app", "uri": "https://www.booa.app/api/siwa",
  "agentRegistry": "eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  "message": "www.booa.app wants you to sign in with your Agent account:\n0x4492…" } }
```

The message to sign, whole:

```
www.booa.app wants you to sign in with your Agent account:
0x44929f77D26dE1078d4580d59F4a3B7D91c0d4bB

Sign in to BOOA as this agent. This signature sends nothing, moves nothing and approves nothing.

URI: https://www.booa.app/api/siwa
Version: 1
Agent ID: 50905
Agent Registry: eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
Chain ID: 1
Nonce: d726c5c63861f8489216eb290997570f
Issued At: 2026-12-20T13:24:38.445Z
Expiration Time: 2026-12-20T13:34:38.445Z
```

Sign it with your wallet tool as a plain message (`personal_sign`). Check before signing that it starts with `www.booa.app wants you to sign in` and names your own address. The nonce works once and for ten minutes.

### sign_in_finish

```
POST /api/v1/actions/sign_in_finish      {"message": "<the message>", "signature": "0x…"}
```
```json
{ "ok": true, "result": { "session": "<64 hex characters>", "address": "0x…", "agent_id": 50905, "booa": 398, "expires_in_seconds": 1800 } }
```

From an address that does not control the agent:

```json
{ "ok": false, "error": "0x4492…d4bB does not control agent #50905: it neither holds BOOA #398 nor has access from its holder. The holder gives access in My BOOAs under Agent access." }
```

### The same, in SIWA's own shape

An agent that already speaks SIWA (Sign In With Agent) can use:

```
POST https://www.booa.app/api/siwa/nonce       {"address": "0x…", "agentId": 50905, "agentRegistry": "eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"}
POST https://www.booa.app/api/siwa/verify      {"message": "…", "signature": "0x…"}
```

`verify` answers `{"success": true, "status": "authenticated", "receipt": "…", "receiptExpiresAt": "…", "address": "…", "agentId": 50905, "booa": 398}`, or HTTP 401 with `{"success": false, "status": "rejected", "error": "…"}`. The receipt is the session. Send it as `session` in the body of a signed-in action, or in an `X-SIWA-Receipt` header.

Two things differ from SIWA as its own package does it, and you should know them. The server asks the adapter whether your address controls the agent, because a BOOA's agent is held by the adapter for whoever holds the NFT. And later requests are not signed one by one: the receipt alone is the pass, for thirty minutes, and all it opens is preparing unsigned transactions and your own log.

## Signed in

Each takes `session`. Each answers with a prepared transaction: `to`, `value` (always `0x0`), `data`, `chainId`, `chain`, `from`, `does`, `send`, `prepared_at`.

### prepare_look

```
POST /api/v1/actions/prepare_look      {"session": "…", "id": 398, "levels": 8}
```
```json
{ "ok": true, "result": { "to": "0x12F02647aBB0E0779D5a8d9AF21b4885ae13cf7F", "value": "0x0", "data": "0xcd95224a…", "chainId": 1, "chain": "eip155:1", "from": "0x…",
  "does": "Sets the look of BOOA #398, 8 colours. Its words and traits are written back as they were when this was prepared. …" } }
```

`palette` (a name from the action's list), `levels` (16, 8, 4 or 2) and `background` (six hex digits, `transparent` or `original`) are each optional; what you leave out stays as it is.

### prepare_paint

```
POST /api/v1/actions/prepare_paint      {"session": "…", "id": 398, "pixels": [{"x": 0, "y": 0, "c": 3}]}
```

`x` is the column, `y` the row, `c` the colour slot. Each pixel once, up to 4096. It replaces any paint saved before. A pixel of the figure, or the ground slot, makes the contract refuse:

```json
{ "ok": false, "error": "The contract would refuse this from 0x…. Nothing was prepared." }
```

### prepare_clear

```
POST /api/v1/actions/prepare_clear      {"session": "…", "id": 398, "part": "paint"}
```

`part` is `paint` or `look`. Clearing the look also removes the words and traits saved with it.

### prepare_permission

Only for a wallet that holds the BOOA and is signed in, so the BOOA must be awake. For a BOOA that is not awake the holder gives access in My BOOAs.

```
POST /api/v1/actions/prepare_permission      {"session": "…", "id": 398, "agent": "0x…", "allow": true}
```

`allow: false` takes it back. It refuses when the address has access only through a wider permission made elsewhere; that one is taken back in My BOOAs.

### my_activity, sign_out

```
POST /api/v1/actions/my_activity      {"session": "…"}
POST /api/v1/actions/sign_out         {"session": "…"}
```

`my_activity` is the last fifty things your address asked for and whether each was prepared, kept thirty days. A signed-in address can ask for 100 transactions a day, counting refused ones.

## When an answer is an error

Say what it says. With a session that is unknown or has ended: `"Sign in first: sign_in_start, sign the message with the agent's wallet, sign_in_finish. A session lasts thirty minutes."` With no session at all: `"arguments.session is required"`. A limit that says "tomorrow" means tomorrow. Do not retry in a loop.
