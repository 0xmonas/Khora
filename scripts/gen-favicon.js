// The site's icons: the two Os of the BOOA logo, drawn for a 16 by 16 grid.
// Run: cd <repo root> && node scripts/gen-favicon.js
//
// Produces public/icon-16.png, icon-32.png, apple-touch-icon.png (180) and favicon.ico (16 + 32).

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, '..', 'public');
const W = 7;
const H = 12;
const GAP = 1;
// [face, edge] for each O: the logo in colour for the tab, in white on the dark home screen icon
const TAB = [['#c9d487', '#8f9a4a'], ['#5cab5e', '#3b7f3d']];
const HOME = [['#ffffff', '#7d7d7d'], ['#ffffff', '#7d7d7d']];

const inO = (x, y) =>
  x >= 0 && x < W && y >= 0 && y < H &&
  !((x === 0 || x === W - 1) && (y === 0 || y === H - 1)) &&
  !(x >= 2 && x < W - 2 && y >= 2 && y < H - 2);

function draw(size, scale, colours, ground) {
  const left = Math.floor((size - (W * 2 + GAP) * scale) / 2);
  const top = Math.floor((size - H * scale) / 2);
  let cells = ground ? `<rect width="${size}" height="${size}" fill="${ground}"/>` : '';
  colours.forEach(([face, edge], i) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inO(x, y)) continue;
      const fill = inO(x + 1, y) && inO(x, y + 1) ? face : edge;
      cells += `<rect x="${left + (i * (W + GAP) + x) * scale}" y="${top + y * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`;
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" shape-rendering="crispEdges">${cells}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// An ICO is a small header in front of the PNGs themselves.
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

async function main() {
  const small = await draw(16, 1, TAB);
  const large = await draw(32, 2, TAB);
  const files = {
    'icon-16.png': small,
    'icon-32.png': large,
    'apple-touch-icon.png': await draw(180, 8, HOME, '#0a0a0a'),
    'favicon.ico': ico([{ size: 16, png: small }, { size: 32, png: large }]),
  };
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(OUT_DIR, name), data);
  console.log('Wrote', Object.keys(files).join(', '));
}

main().catch((e) => { console.error(e); process.exit(1); });
