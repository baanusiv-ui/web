import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const LOGO_PATH = path.join(ROOT, 'public/assets/aistudio/llogo_d890f730.jpg');
const PUBLIC_DIR = path.join(ROOT, 'public');

/**
 * Extract the exact burnt-orange ornamental kolam knot from the official logo
 * (detected bounding box in 774x336 logo: x=345..438, y=51..144)
 * and convert its white backdrop to clean alpha transparency.
 */
async function extractKnotPngBuffer() {
  const extractRegion = { left: 342, top: 48, width: 100, height: 100 };
  const { data, info } = await sharp(LOGO_PATH)
    .extract(extractRegion)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    // Distance from pure white (255,255,255)
    const minChannel = Math.min(r, g, b);
    const whiteness = (r + g + b) / 3;
    if (whiteness > 242 && minChannel > 230) {
      out[i + 3] = 0;
    } else if (minChannel > 180) {
      const alpha = Math.max(0, Math.min(255, Math.round(((245 - minChannel) / 65) * 255)));
      out[i + 3] = alpha;
    } else {
      out[i + 3] = 255;
    }
  }

  return sharp(out, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

/**
 * Build a multi-resolution ICO binary embedding PNG frames (16x16, 32x32, 48x48).
 */
function buildIcoFromPngBuffers(frames) {
  const count = frames.length;
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + count * entrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(count, 4);

  const entries = [];
  for (const { size, buffer } of frames) {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buffer.length;
    entries.push(entry);
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.buffer)]);
}

async function renderIconSquare(knotBuffer, size, paddingRatio, rounded = true) {
  const innerSize = Math.round(size * (1 - paddingRatio * 2));
  const resizedKnot = await sharp(knotBuffer)
    .resize(innerSize, innerSize, {
      kernel: sharp.kernel.lanczos3,
      fit: 'contain',
      background: { r: 255, g: 248, b: 235, alpha: 0 },
    })
    .png()
    .toBuffer();

  const radius = rounded ? Math.round(size * 0.22) : 0;
  const strokeWidth = Math.max(1, Math.round(size * 0.02));
  const inset = strokeWidth / 2;

  const bgSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#FFF8EB" />
      ${
        rounded
          ? `<rect x="${inset}" y="${inset}" width="${size - strokeWidth}" height="${size - strokeWidth}" rx="${Math.max(0, radius - inset)}" ry="${Math.max(0, radius - inset)}" fill="none" stroke="#792509" stroke-opacity="0.18" stroke-width="${strokeWidth}" />`
          : ''
      }
    </svg>
  `);

  const offset = Math.round((size - innerSize) / 2);

  return sharp(bgSvg)
    .composite([{ input: resizedKnot, left: offset, top: offset }])
    .png()
    .toBuffer();
}

async function generateOgImage() {
  const width = 1200;
  const height = 630;

  // Clean logo with white matched onto warm ivory (trim 6px right-edge border artifact)
  const meta = await sharp(LOGO_PATH).metadata();
  const { data, info } = await sharp(LOGO_PATH)
    .extract({ left: 0, top: 0, width: (meta.width || 774) - 8, height: meta.height || 336 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const minC = Math.min(r, g, b);
    if (r > 235 && g > 235 && b > 235) {
      out[i] = 255;
      out[i + 1] = 248;
      out[i + 2] = 235;
    } else if (minC > 210) {
      const t = (minC - 210) / 45;
      out[i] = Math.round(r * (1 - t) + 255 * t);
      out[i + 1] = Math.round(g * (1 - t) + 248 * t);
      out[i + 2] = Math.round(b * (1 - t) + 235 * t);
    }
  }

  const ivoryLogo = await sharp(out, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .resize(760, 330, { fit: 'contain', background: { r: 255, g: 248, b: 235, alpha: 1 } })
    .png()
    .toBuffer();

  // Traditional Kolam border + bilingual text backdrop SVG
  const bgSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="${width}" height="${height}" fill="#FFF8EB" />
      <rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="20" fill="none" stroke="#792509" stroke-opacity="0.22" stroke-width="2" />
      <rect x="40" y="40" width="${width - 80}" height="${height - 80}" rx="14" fill="none" stroke="#C3440C" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="6 6" />

      <!-- Corner Pulli Kolam accents -->
      <g fill="#792509" fill-opacity="0.24">
        <circle cx="68" cy="68" r="4" /><circle cx="88" cy="68" r="4" /><circle cx="68" cy="88" r="4" />
        <circle cx="${width - 68}" cy="68" r="4" /><circle cx="${width - 88}" cy="68" r="4" /><circle cx="${width - 68}" cy="88" r="4" />
        <circle cx="68" cy="${height - 68}" r="4" /><circle cx="88" cy="${height - 68}" r="4" /><circle cx="68" cy="${height - 88}" r="4" />
        <circle cx="${width - 68}" cy="${height - 68}" r="4" /><circle cx="${width - 88}" cy="${height - 68}" r="4" /><circle cx="${width - 68}" cy="${height - 88}" r="4" />
      </g>

      <text x="${width / 2}" y="504" text-anchor="middle" font-family="Georgia, serif" font-size="28" font-weight="600" fill="#792509" letter-spacing="0.5">
        Paanagam Café · A Cup of Coffee, A Thousand Stories
      </text>
      <text x="${width / 2}" y="546" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#302019" fill-opacity="0.82">
        3/15, Trichy Road, Valayapatty, Namakkal · Grand Opening 27 Dec 2026 · +91 7871797171
      </text>
    </svg>
  `);

  const ogPng = await sharp(bgSvg)
    .composite([{ input: ivoryLogo, left: Math.round((width - 760) / 2), top: 96 }])
    .png({ compressionLevel: 9 })
    .toBuffer();

  fs.writeFileSync(path.join(PUBLIC_DIR, 'og-image.png'), ogPng);
}

function generateFaviconSvg() {
  // Scalable vector representation of the official 4-loop diagonal ornamental kolam knot in #C3440C
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <style>
      .bg { fill: #FFF8EB; stroke: #792509; stroke-opacity: 0.22; }
      @media (prefers-color-scheme: dark) {
        .bg { fill: #FFF8EB; stroke: #C3440C; stroke-opacity: 0.45; }
      }
    </style>
  </defs>
  <rect class="bg" x="4" y="4" width="120" height="120" rx="28" stroke-width="3" />
  <g fill="none" stroke="#C3440C" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round">
    <!-- Four cardinal ornamental loops forming the traditional kolam knot -->
    <path d="M 64 64 L 46 46 C 36 36 44 20 64 20 C 84 20 92 36 82 46 L 46 82 C 36 92 44 108 64 108 C 84 108 92 92 82 82 Z" />
    <path d="M 64 64 L 46 82 C 36 92 20 84 20 64 C 20 44 36 36 46 46 L 82 82 C 92 92 108 84 108 64 C 108 44 92 36 82 46 Z" />
  </g>
  <circle cx="64" cy="34" r="3.2" fill="#C3440C" />
  <circle cx="64" cy="94" r="3.2" fill="#C3440C" />
  <circle cx="34" cy="64" r="3.2" fill="#C3440C" />
  <circle cx="94" cy="64" r="3.2" fill="#C3440C" />
</svg>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.svg'), svg, 'utf8');
}

async function main() {
  const knotBuffer = await extractKnotPngBuffer();

  // Save clean favicons & PWA icons
  const png16 = await renderIconSquare(knotBuffer, 16, 0.12, true);
  const png32 = await renderIconSquare(knotBuffer, 32, 0.14, true);
  const png48 = await renderIconSquare(knotBuffer, 48, 0.14, true);
  const apple180 = await renderIconSquare(knotBuffer, 180, 0.16, false);
  const icon192 = await renderIconSquare(knotBuffer, 192, 0.16, true);
  const icon512 = await renderIconSquare(knotBuffer, 512, 0.16, true);
  const maskable512 = await renderIconSquare(knotBuffer, 512, 0.22, false);

  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-16x16.png'), png16);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-32x32.png'), png32);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), apple180);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-192.png'), icon192);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-512.png'), icon512);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'maskable-icon-512.png'), maskable512);

  const icoBuffer = buildIcoFromPngBuffers([
    { size: 16, buffer: png16 },
    { size: 32, buffer: png32 },
    { size: 48, buffer: png48 },
  ]);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), icoBuffer);

  generateFaviconSvg();
  await generateOgImage();

  console.log('Generated all Paanagam favicon, PWA icon, and OG assets successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
