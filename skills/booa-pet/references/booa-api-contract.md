# BOOA API contract

The skill makes two requests per run. Both are public, need no key and
are rate-limited, so fetch each one once.

## Identity and traits

```
GET https://www.booa.app/api/v1/booas/<tokenId>
```

The skill reads:

- `identity.name`, used as the pet's display name
- `identity.description`, `creature`, `vibe`, `emoji`, `personality[]`,
  `boundaries[]`, `skills[]`, `domains[]`, kept in `pet_metadata.json`
- `attributes[]`, the full list of `trait_type` and `value`. The visual
  ones (Hair, Eyes, Mouth, Outfit, Skin, Eyewear, Headwear, Palette and
  so on) lock the look in the body-extension prompt.

A token without `Eyewear` has no such entry. Treat that as "no eyewear".
Do not rely on the order of the list.

## Art

```
GET https://www.booa.app/api/v1/booas/<tokenId>/image.svg
```

The BOOA as it looks today: a 64 x 64 pixel-art SVG with its background,
including any palette, background or paint its holder chose.

An id that does not exist answers 404. The full API is described at
https://www.booa.app/llms.txt.
