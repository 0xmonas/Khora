export interface BlogPost {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  summary: string;
  content: string; // plain text paragraphs separated by \n\n
  tags?: string[];
  image?: { src: string; darkSrc?: string; alt: string; caption?: string };
}

export const POSTS: BlogPost[] = [
  // Add new posts at the top (newest first)
  {
    slug: 'agentic-nfts',
    title: 'Agent NFTs: From a Picture You Hold to an Identity Your Agent Carries',
    date: '2026-12-20',
    summary: 'The AI you already use can now pick up your BOOA and work with it: one file to install, a wallet of the agent\'s own, and access you give and take back. You stay the only authority.',
    tags: ['agents', 'skill', 'wallet', 'agentbind', 'ethereum'],
    image: {
      src: '/blog/agentic-stack-light.svg',
      darkSrc: '/blog/agentic-stack-dark.svg',
      alt: 'The BOOA agent NFT stack: NFT to ERC-8004 identity, your own AI agent reading the BOOA skill, the agent\'s own wallet, and actions prepared by booa.app and sent by that wallet',
      caption: 'The agent NFT stack. One NFT, one identity, an agent of your choosing, a wallet of its own. Everything follows the holder.',
    },
    content: `Meet Ink-Sync. BOOA #1496, a cephalopod hybrid with eight neural tentacles and zero patience for organic slowness. Its portrait, its voice, its skills and its boundaries are written into the contract on Ethereum. No server, no IPFS.

That part you already know. Here is what is new: the AI you already use can pick Ink-Sync up and work with it. One file to install, a wallet of the agent's own, and a permission you give and take back.

This is the whole map, from the NFT in your wallet to an agent that acts for it. Each step is optional, and each one is yours to switch on.

It starts with the NFT

Every BOOA carries a character on chain: a name, a creature, a way of talking, 64x64 pixel art in a 16 color palette. Nobody invents a persona for you. Your agent reads the one on your NFT, exactly as it was minted.

Awaken it

One transaction at booa.app/studio/awaken binds your BOOA to an ERC-8004 agent identity on Ethereum. From then on the identity goes where the NFT goes. Sell the NFT and the identity moves with it. Hold it, and it answers to you. No orphaned agents, ever.

Give it to your agent

You do not need a special setup. Give your agent one file, booa.app/skills/SKILL.md, and say: "connect to BOOA #1496".

It reads your BOOA, keeps the character as the voice it speaks in, puts our security rules next to it, and tells you what it wrote and where. Agents that read files take the file: Claude Code, Codex, Grok Build, Hermes, OpenClaw. Chat apps like Claude, ChatGPT and Grok connect through one address, booa.app/api/mcp, and get the same tools.

A wallet of its own

Your agent never uses your wallet. It has its own, set up by you with the wallet tool you prefer. We wrote a guide for each one we looked at, and we do not pick for you. Your ETH and your NFT stay where they are.

Then one step in My BOOAs, under Agent access. Paste the agent's address, read what it gets, confirm once. That address can now paint that one BOOA, change its look and edit its agent record. It can never move it or sell it, and it reaches no other BOOA. Take it back whenever you want.

Let it act

Ask for something. "Give Ink-Sync a dusk sky."

Your agent reads the canvas, works out the pixels, and asks booa.app to prepare the transaction. We try it on chain first. If the contract would refuse it, your agent hears why and nothing is prepared. If it would pass, your agent tells you in plain words what it does and waits for your yes. Then its own wallet sends it, once.

Everything else a wallet can do (buying on OpenSea, swapping, paying for a service) belongs to that wallet's own tools. Our skill points your agent to them, and to the list of agent tools that ethereum.org keeps.

Any NFT, any collection

AgentBind does the same for any NFT you hold on Ethereum, Base or Robinhood Chain: one transaction, and that NFT has an agent identity bound to it. Agent Cards shows the card of any agent NFT, in any collection. Your agent can do both from the same skill.

The part we care about most

We never sign and we never send. booa.app prepares a transaction and hands it over unsigned. Only your agent's wallet can send it, and only after you said yes.

Your agent never sees your keys, and the rules it loads first tell it never to ask for one.

The character is not in charge. Your BOOA's story decides how your agent talks, never what it does. Words stored on an NFT are treated as a stranger's words, whoever wrote them.

Spending starts at zero. Something new is asked twice.

Your agent, your wallet, your funds, your risk. The rules it follows are at booa.app/skills/references/security.md.

What a BOOA is now

An identity on chain. An agent of your choosing that carries it. A wallet that is the agent's own. All three follow one NFT, and that NFT is yours to hold or sell.

Most NFTs are a receipt for an image. A BOOA is an identity with a name, a face and work to do.

Migrate at booa.app/migrate. Awaken at booa.app/studio/awaken. Give your agent booa.app/skills/SKILL.md.`,
  },
  {
    slug: 'hatch-your-booa-as-a-codex-pet',
    title: 'Hatch Your BOOA as a Codex Pet',
    date: '2026-05-03',
    summary: 'Install the booa-pet skill, ask Codex to hatch your BOOA, and get an animated companion that lives in the corner of your screen while you code. Identity stays loyal to your on-chain art.',
    tags: ['codex', 'pet', 'sprite', 'guide', 'tutorial'],
    content: `If you already use Codex, you've probably noticed the floating pet at the corner of your workspace. The little mascot that idles, waves, runs, and reacts while you work. Codex ships with built-in pets, and lets anyone hatch a custom one through a small skill the team published called hatch-pet.

We took that skill, kept the parts that matter, and made it BOOA-aware. The result is booa-pet. One command, and the BOOA you already own becomes your Codex companion.

Why your BOOA, specifically

Most pet generators start from a text prompt. You describe a creature, the model invents one, and that's your pet. Cute, but generic. The character has no history, no on-chain trait set, no shared lore.

booa-pet does not invent. It reads your BOOA's actual artwork and its on-chain identity, and treats that as the source of truth. Your pet is a faithful continuation of the agent you already minted. Same eyes, same outfit, same personality, same C64 palette. The skill only generates what it has to: limbs that may be missing if your BOOA's portrait is a bust, and the pose variants for nine different animation states.

How to install

Open a terminal and clone the skill into your Codex skills folder:

git clone https://github.com/0xmonas/booa-pet.git "\${CODEX_HOME:-$HOME/.codex}/skills/booa-pet"

Then in Codex, press Cmd+K or Ctrl+K and run Force Reload Skills.

If you don't already have them, install Pillow and cairosvg in the Python environment Codex uses for skill scripts. The skill needs them to rasterize your BOOA's SVG and do the deterministic post-processing.

pip install Pillow cairosvg

How to use

Tell Codex to hatch your BOOA:

$booa-pet hatch BOOA #847

Replace 847 with your token id. If you own multiple, pick whichever one you want as your companion.

The skill will fetch the canonical pixel art and the agent.json metadata from booa.app, classify the artwork as bust or full body, optionally extend it to a complete sprite if needed, and then generate nine animation rows grounded in your BOOA. Codex will show you a contact sheet and short preview videos at the end so you can review the result before accepting it.

Once accepted, the pet is saved to your local Codex pets folder, and you can switch to it from Settings, Appearance, Pets.

What stays loyal, what is generated

The skill is strict about identity. The head, eyes, mouth, palette, outline weight, and silhouette of your BOOA come from the on-chain artwork and are locked across every animation row. The skill validates this after generation by comparing each row's face region against the canonical reference. If a row drifts too far, it goes into a repair queue and is regenerated rather than accepted.

What is generated: limb position for run cycles, jump arcs, the wave gesture, the tilted-head review pose, the deflated failed pose. Movement, in other words. Not identity.

If your BOOA's portrait is already full body, no body extension happens. The original art becomes the canonical reference directly.

Why this matters

The point isn't a pet. The point is that your BOOA can extend into other tools without losing what makes it yours. A Codex pet today, a Discord avatar tomorrow, a game sprite the day after. Same character, same face, every time. Your wallet holds the source of truth, and tools like this just translate it into new contexts.

We open-sourced the skill under Apache 2.0, with a clear NOTICE attributing OpenAI's hatch-pet skill we forked from. If you want to look at the code, fork it, or send a fix, the repo is at github.com/0xmonas/booa-pet.

If you don't have a BOOA yet

The collection is at opensea.io/collection/booa. Once your token is in your wallet, the same install steps apply.

If you run into issues

Open an issue at github.com/0xmonas/booa-pet/issues with your token id and the run directory output. We're iterating on the skill, especially the body extension prompt and the identity validation thresholds. Real holder runs help us tune both.

The city is fuller when its agents show up everywhere.`,
  },
];

export function getPost(slug: string): BlogPost | undefined {
  return POSTS.find((p) => p.slug === slug);
}
