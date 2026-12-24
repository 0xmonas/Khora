# Contributing

Bug reports, ideas and pull requests are welcome.

- **A bug or an idea:** [open an issue](https://github.com/0xmonas/BOOA/issues/new/choose).
- **A security problem:** never in an issue. Follow the [security policy](SECURITY.md).
- **A bigger change:** open an issue first, so nobody builds something that will not be merged.

## Run it

Node 22 or newer.

```bash
npm install
cp .env.example .env    # every key is explained in the file
npm run dev
```

## Before a pull request

```bash
npm run lint
npx tsc --noEmit
npm test
```

- One change per pull request, with a short title that says what it does.
- A bug fix comes with a test that fails without it.
- A new or renamed route goes into [FLOW.md](../FLOW.md). A test checks this.
- A change you can see comes with a screenshot, light and dark.
- Never commit a key, a seed phrase or a filled `.env`.

The logos and the rules for using them are in the [brand kit](../brand/README.md).
