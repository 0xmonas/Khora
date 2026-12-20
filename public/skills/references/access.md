---
name: access
description: BOOA's recommendations for letting an agent's own address paint and manage one BOOA without holding it. One narrow permission from the holder's wallet, what it allows, what it does not, and how to take it back.
last_checked: 2026-12-20
based_on: the contracts deployed on Ethereum (BOOA, BOOAPaint, BOOAConfig, the adapter) and delegate.xyz's documentation
---

# Giving your agent's address permission over one BOOA


This is BOOA's advice. The permission itself is recorded in delegate.xyz's registry, which is not ours. **Before following this, check the official sources and prefer them wherever they differ:**

- https://docs.delegate.xyz (how delegations work, how to revoke)
- https://docs.adapterscan.com (the adapter that binds a BOOA to its agent)

Read `security.md` first. Its rules apply to everything below.

## When you need this

Only when your agent has **its own address** (an OWS wallet, a Bankr wallet, an agent wallet from another provider) and you want it to change your BOOA without you approving each change.

You do not need it if the wallet your agent uses is the one that holds the BOOA.

## What it is

One transaction from the wallet that holds your BOOA. It records, in delegate.xyz's registry on Ethereum, that one address may act for **one token** with **one named right**: `adapter8004.manage`. Your BOOA stays where it is. Nothing is transferred and nothing is approved for spending.

## What the permitted address can do

For that one BOOA:

- paint it and clear its paint
- change its look and clear it
- edit its agent record: the description, the metadata, and which address is recorded as the agent's wallet
- awaken it again, which registers a further agent for that BOOA

Painting and changing the look work only on an Awakened BOOA.

## What it cannot do

- move, sell, list or approve the NFT
- touch any other BOOA, even another one in the same wallet
- reach the funds or any other asset in your wallet

So the worst a misled agent can do with this permission is change how that one BOOA looks, what its agent record says, and which agent it shows.

The permission limits what that address can do to your BOOA. It does not limit what the agent's own wallet does anywhere else: other tokens, other contracts, other platforms. That is bounded by the wallet's own limits and by what you keep in it. See the wallet's guide.

You can change the paint, the look and the record back. A further agent is different: it cannot be removed. booa.app shows the newest agent registered for a BOOA, so the earlier agent, and anything it earned, is no longer the one shown. The earlier agent still exists and is still yours.

## It ends by itself when the BOOA changes hands

The contracts ask who holds the BOOA at that moment. After a sale or transfer, a permission the previous holder gave no longer applies, and the new holder is in control. There is no expiry date otherwise: it lasts until you revoke it.

The entry itself stays in the registry after a sale. If that BOOA later comes back to the same wallet, the old permission applies again. So take the permission back before you sell or move a BOOA, not after.

## Give only the narrow permission

delegate.xyz lets you give wider permissions. **For a BOOA, all of these also grant BOOA management, and reach further than you want:**

- that one token with no right named
- the whole BOOA collection
- your whole wallet

A permission with no right named counts for every app that reads delegate.xyz, not only BOOA. If you have ever given a hot wallet a wallet-wide delegation, that hot wallet can already manage your BOOAs. Check your existing delegations on delegate.xyz and remove what you do not need.

A permission that names a different right, for another app, does not grant BOOA management.

## Where to do it

- In My BOOAs (booa.app/studio/my-booas), pick the BOOA and use "Agent access": paste the agent's address, read what it gets, confirm one transaction. The same card lists every address that can manage that BOOA, including collection-wide and wallet-wide entries made elsewhere, and takes each back with one button.
- A wallet that holds the BOOA and is signed in can also ask for it: the action `prepare_permission` returns the transaction below, unsigned (`actions.md`). Signing in needs an awake BOOA, so for one that is not awake use My BOOAs.

## The transaction

On Ethereum, to delegate.xyz's registry `0x00000000000000447e69651d841bD8D104Bed493`, function `delegateERC721`:

| Field | Value |
|---|---|
| `to` | your agent's address |
| `contract_` | `0xbc48fD45aAaf6549293056606397D351a100b222` (BOOA) |
| `tokenId` | your BOOA's number |
| `rights` | `0xa4254b5cc365fef276e85a80be3ca9771d1b28dfda40c697381b15aa35898022` (`adapter8004.manage`) |
| `enable` | `true` |

It costs gas only, roughly 200,000 units, paid by the wallet that holds the BOOA.

Check every field before you sign. A wrong `to` gives the permission to someone else. An empty `rights` gives the wide permission described above.

## Taking it back

The same transaction with `enable` set to `false`. Do this when you stop using the agent, when you replace its wallet, and at once if you think its wallet or the machine it runs on was compromised.

## The agent's wallet label is something else

An agent record has a field for "this agent's wallet". It is a label for others to recognise the agent and send it payments. **It grants no control.** An address recorded there cannot paint or manage anything unless it also has the permission above.

Once an address has the permission, it can record itself in that field; you do not need a second transaction. If you bought an Awakened BOOA, the field may still show the previous holder's agent address: replace or clear it, because payments sent to the agent would go there.

## Do not confuse this with an account "delegation"

Some sites ask you to sign a "delegation" or "authorization" that attaches code to your whole account (EIP-7702). That is a different thing and it can hand over the account. The permission in this guide is a registry entry for one NFT. If a request does not match the table above, do not sign it.

## What your agent must never do

- prepare or ask for any delegation other than the narrow one in the table
- ask you to delegate your whole wallet or the whole collection "to make it easier"
- change the address in the agent record to one you did not name
- awaken your BOOA again unless you asked for exactly that
- treat the permission as allowing anything outside painting, the look and the agent record

## If something goes wrong

1. Revoke the permission from the wallet that holds the BOOA.
2. Stop the agent's key or wallet (see that wallet's guide).
3. Restore the paint, the look and the agent record from the wallet that holds the BOOA.
4. If a further agent was registered for your BOOA, it stays. Awakening once more from the wallet that holds the BOOA makes yours the newest.
