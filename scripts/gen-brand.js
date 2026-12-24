// Draws the BOOA logo and everything made from it: the site's two logo files and the brand kit in brand/.
// Run: cd <repo root> && node scripts/gen-brand.js            (logos, profile pictures)
//      cd <repo root> && node scripts/gen-brand.js --banners  (also the banners; reads the art from booa.app)
//
// One drawing, 47 by 12 cells. Light comes from the top left, so the lower and right cells of a stroke take the shade.

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const W = 47;
const H = 12;
const DARK = '#0a0a0a';
const LIGHT = '#efefef';

const rep = (row, n) => Array(n).fill(row);
const FULL = 'XXXXXXXXXXX';
const ROUND = '.XXXXXXXXX.';
const CAP = '..XXXXXXX..';
const SIDES = 'XXX.....XXX';
const BAR = 'XXXXXXXXXX.';
const BAR_CAP = 'XXXXXXXXX..';
const O = [CAP, ROUND, ...rep(SIDES, 8), ROUND, CAP];
const LETTERS = [
  [BAR_CAP, BAR, ...rep(SIDES, 3), BAR, BAR, ...rep(SIDES, 3), BAR, BAR_CAP],
  O,
  O,
  [CAP, ROUND, ...rep(SIDES, 4), FULL, FULL, ...rep(SIDES, 4)],
];

// [face, shade] for B, O, O, A. The faces in colour are BOOA's own C64 palette.
const TONES = {
  color: [['#50459b', '#352d73'], ['#c9d487', '#8f9a4a'], ['#5cab5e', '#3b7f3d'], ['#9f4e44', '#72332c']],
  white: rep(['#ffffff', '#7d7d7d'], 4),
  black: rep(['#565656', '#161616'], 4),
  'flat-black': rep(['#292929', '#292929'], 4),
  'flat-white': rep(['#ffffff', '#ffffff'], 4),
};
TONES['flat-color'] = TONES.color.map(([face]) => [face, face]);

/** Rows of equal cells as rectangles, so the file stays small. `only` keeps some letters: [1, 2] is the two Os. */
function cells(tone, only = [0, 1, 2, 3]) {
  const first = only[0] * 12;
  return only.map((i) => {
    const on = (x, y) => LETTERS[i][y]?.[x] === 'X';
    let out = '';
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < 11; x++) {
        if (!on(x, y)) continue;
        const colour = (cx) => (on(cx, y) ? TONES[tone][i][on(cx, y + 1) && on(cx + 1, y) ? 0 : 1] : null);
        let n = 1;
        while (colour(x + n) === colour(x)) n++;
        out += `<rect x="${i * 12 - first + x}" y="${y}" width="${n}" height="1" fill="${colour(x)}"/>`;
        x += n - 1;
      }
    }
    return out;
  }).join('');
}

const svg = (tone) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${cells(tone)}</svg>\n`;

/** The logo as a layer at a whole number of pixels per cell. */
const mark = (tone, cell, x, y, only) => `<g transform="translate(${x} ${y}) scale(${cell})">${cells(tone, only)}</g>`;
const page = (w, h, ground, body) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" shape-rendering="crispEdges">${ground ? `<rect width="${w}" height="${h}" fill="${ground}"/>` : ''}${body}</svg>`);

function write(file, data) {
  const to = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
  console.log(file);
}
const png = async (file, buffer) => write(file, await sharp(buffer).png({ palette: true, compressionLevel: 9 }).toBuffer());

async function logos() {
  write('public/booalogo.svg', svg('color'));
  write('public/booalogo-dark.svg', svg('white'));
  for (const tone of Object.keys(TONES)) {
    write(`brand/logo/booa-${tone}.svg`, svg(tone));
    await png(`brand/logo/booa-${tone}.png`, page(W * 40, H * 40, null, mark(tone, 40, 0, 0)));
  }
  for (const [name, tone, ground] of [['dark', 'white', DARK], ['light', 'color', LIGHT], ['flat-dark', 'flat-white', DARK], ['flat-light', 'flat-color', LIGHT]]) {
    // 1024 square. Every platform crops it to a circle, so both stay well inside one.
    await png(`brand/profile/booa-${name}.png`, page(1024, 1024, ground, mark(tone, 16, 136, 416)));
    if (!name.startsWith('flat')) await png(`brand/profile/booa-eyes-${name}.png`, page(1024, 1024, ground, mark(tone, 26, 213, 356, [1, 2])));
  }
}

// Twenty BOOAs in two rows, with the logo under them on the right. The ground is the characters' own black.
const CAST = [17, 72, 237, 348, 403, 569, 624, 734, 789, 955, 1357, 1010, 1231, 1286, 1397, 1562, 1673, 1783, 1838, 1949];
async function banners() {
  const art = await Promise.all(CAST.map(async (id) => {
    const res = await fetch(`https://www.booa.app/api/v1/booas/${id}/image.svg`);
    if (!res.ok) throw new Error(`BOOA #${id}: ${res.status}`);
    return sharp(Buffer.from(await res.arrayBuffer()), { density: 72 }).resize(64, 64, { kernel: 'nearest' }).png().toBuffer();
  }));
  for (const [file, w, h, cols, size, cell] of [
    ['brand/banner/x-banner-1500x500.png', 1500, 500, 10, 128, 3],
    ['brand/banner/github-1280x640.png', 1280, 640, 9, 128, 4],
  ]) {
    const left = (w - cols * size) / 2;
    const gap = 40;
    const top = Math.round((h - size * 2 - gap - H * cell) / 2);
    const tiles = await Promise.all(art.slice(0, cols * 2).map(async (input, i) => ({
      input: await sharp(input).resize(size, size, { kernel: 'nearest' }).toBuffer(),
      left: left + (i % cols) * size,
      top: top + Math.floor(i / cols) * size,
    })));
    const base = page(w, h, '#000000', mark('white', cell, left + cols * size - W * cell, top + size * 2 + gap));
    write(file, await sharp(base).composite(tiles).png({ compressionLevel: 9 }).toBuffer());
  }
}

(async () => {
  await logos();
  if (process.argv.includes('--banners')) await banners();
})().catch((e) => { console.error(e); process.exit(1); });
