import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
async function writeChanged(path, bytes) {
  try { if ((await readFile(path)).equals(Buffer.from(bytes))) return; } catch { /* First build. */ }
  await writeFile(path, bytes);
}
await mkdir('public/images/card-previews', { recursive: true });
const assets = {};
let fullBytes = 0, previewBytes = 0;
for (const name of (await readdir('public/images/cards')).filter((name) => name.endsWith('.webp')).sort()) {
  const full = await readFile(`public/images/cards/${name}`);
  const preview = await sharp(full).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  await writeChanged(`public/images/card-previews/${name}`, preview);
  assets[name] = { full: hash(full), preview: hash(preview) };
  fullBytes += full.length; previewBytes += preview.length;
}
await writeChanged('src/data/cardAssets.json', JSON.stringify(assets, null, 2) + '\n');
console.log(`Card assets: ${Object.keys(assets).length}, full ${(fullBytes / 1e6).toFixed(2)} MB, previews ${(previewBytes / 1e6).toFixed(2)} MB`);
