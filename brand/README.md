# BOOA brand kit

Everything here is drawn by `scripts/gen-brand.js`, except the closing animation. Use the files as they are.

## Which logo

| Ground | Use | File |
|---|---|---|
| Dark | White logo | `logo/booa-white` |
| Dark, in colour | Bright colour logo | `logo/booa-color-dark` |
| Light | Colour logo | `logo/booa-color` |
| Light, no colour allowed | Black logo | `logo/booa-black` |
| Light, without the shade | Flat colour logo | `logo/booa-flat-color` |
| Dark, without the shade | Flat white logo, flat bright colour logo | `logo/booa-flat-white`, `logo/booa-flat-color-dark` |
| Light, one ink only (print, stamps, engraving) | Flat black logo | `logo/booa-flat-black` |

Each one is an SVG and a transparent 1880x480 PNG. The logo with the shade is the main one. The flat one is for print, stickers and places where the shade is lost. On dark, white is the first choice and the bright colour logo the second. The two colour logos are not the same: `booa-color` is for light grounds only, `booa-color-dark` for dark grounds only.

## Which picture

| Place | File |
|---|---|
| X, Discord, Telegram, OpenSea profile picture | `profile/booa-dark.png` |
| The same in colour | `profile/booa-color-dark.png` |
| The same on a light page | `profile/booa-light.png` |
| The same three without the shade | `profile/booa-flat-dark.png`, `profile/booa-flat-color-dark.png`, `profile/booa-flat-light.png` |
| Very small places, where the word cannot be read | `profile/booa-eyes-dark.png`, `profile/booa-eyes-color-dark.png`, `profile/booa-eyes-light.png` |
| X header | `banner/x-header.png` (3000x1000), or `x-header-color.png` |
| GitHub social preview | `banner/github.png` (2520x1260), or `github-color.png` |
| Link preview of booa.app | `public/og-banner.png` |
| End of a video, with booa.app | `motion/booa-closing-{16x9,1x1,9x16}-{dark,color-dark,light}.mp4` |
| End of a video about collecting, with the OpenSea link | `motion/booa-closing-opensea-{16x9,1x1,9x16}-{dark,color-dark,light}.mp4` |

Profile pictures are 1024x1024 and stay whole inside a round crop. Banners follow the [Banner Builder](https://booa.app/studio/banner-builder): the same tiles, gaps, thin line and corners, with the logo in the middle of the band below.

## Colours

The faces are from BOOA's own C64 palette.

| Letter | On light: face | shade | On dark: face | shade |
|---|---|---|---|---|
| B | `#50459b` | `#352d73` | `#887ecb` | `#50459b` |
| O | `#c9d487` | `#8f9a4a` | `#c9d487` | `#8f9a4a` |
| O | `#5cab5e` | `#3b7f3d` | `#9ae29b` | `#5cab5e` |
| A | `#9f4e44` | `#72332c` | `#cb7e75` | `#9f4e44` |

White logo `#ffffff` with shade `#7d7d7d`. Black logo `#565656` with shade `#161616`. Flat black logo `#292929`.

Grounds: dark `#0a0a0a`, light `#efefef`. Typeface: [Departure Mono](https://departuremono.com).

## The drawing

- 47 by 12 cells. Light comes from the top left, so the right and lower cells of a stroke are darker.
- Show it at a height that is a multiple of 12 (24, 36, 48 px). Other sizes blur the cells.
- Leave at least 3 cells of empty space on every side, a quarter of its height.
- The two Os are eyes. They can look around and blink in motion. In a still they look straight ahead.
- Do not stretch, tilt, outline, recolour or add a glow, and do not type the logo in a font.

## The name

- **BOOA**, always in capitals. One is "a BOOA", many are "BOOAs", a single one is "BOOA #1357".
- BOOA is 3,333 fully onchain **agent NFTs**. Write "onchain" as one word.

## Make it again

```bash
node scripts/gen-brand.js             # logos and profile pictures, and the site's two logo files
node scripts/gen-brand.js --banners   # also the banners and the link preview, with live art from booa.app
node scripts/gen-favicon.js           # the site's icons
```
