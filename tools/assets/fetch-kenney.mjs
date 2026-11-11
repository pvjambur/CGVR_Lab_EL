// Download the official Kenney Furniture Kit (CC0) and extract its GLB models.
// Usage:
//   node tools/assets/fetch-kenney.mjs                 -> downloads from kenney.nl into assets-src/
//   node tools/assets/fetch-kenney.mjs path/to/kit.zip -> uses a zip you downloaded yourself
// Result: assets-src/kenney_furniture-kit/Models/GLTF format/*.glb  (140 files)
import { unzipSync } from 'fflate';
import fs from 'node:fs';
import path from 'node:path';

const PAGE = 'https://kenney.nl/assets/furniture-kit';
const OUT = path.resolve('assets-src/kenney_furniture-kit');
const MODELS = path.join(OUT, 'Models', 'GLTF format');
const REQUIRED = ['bedDouble', 'loungeSofa', 'kitchenFridgeLarge', 'doorway', 'doorwayFront', 'toilet'];

function manualHelp(reason) {
  console.error(`\nAutomatic download failed: ${reason}\n
Do this instead (1 minute):
  1. Open ${PAGE} in your browser and click Download (you can skip the donation).
  2. Save the zip anywhere, e.g. ~/Downloads/kenney_furniture-kit.zip
  3. Run: node tools/assets/fetch-kenney.mjs ~/Downloads/kenney_furniture-kit.zip\n`);
  process.exit(2);
}

async function findZipUrl() {
  if (process.env.KENNEY_ZIP_URL) return process.env.KENNEY_ZIP_URL;
  const res = await fetch(PAGE, { headers: { 'user-agent': 'PlanWalk asset fetcher (student project)' } });
  if (!res.ok) throw new Error(`asset page returned HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/href="([^"]+\.zip)"/i);
  if (!m) throw new Error('no .zip link found on the asset page');
  return new URL(m[1], PAGE).href;
}

async function getZipBytes(arg) {
  if (arg) {
    if (!fs.existsSync(arg)) manualHelp(`file not found: ${arg}`);
    return new Uint8Array(fs.readFileSync(arg));
  }
  try {
    const url = await findZipUrl();
    console.log('Downloading', url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`zip download returned HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    manualHelp(e.message);
  }
}

const bytes = await getZipBytes(process.argv[2]);
const files = unzipSync(bytes);
let count = 0;
for (const [name, data] of Object.entries(files)) {
  // Keep the GLB models and the licence; zips may or may not have a top-level folder.
  const norm = name.replace(/\\/g, '/');
  const i = norm.indexOf('Models/GLTF format/');
  if (i >= 0 && norm.endsWith('.glb')) {
    const dest = path.join(MODELS, path.basename(norm));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    count++;
  } else if (/(^|\/)License\.txt$/i.test(norm)) {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'License.txt'), data);
  }
}
const missing = REQUIRED.filter((n) => !fs.existsSync(path.join(MODELS, n + '.glb')));
if (count < 100 || missing.length) {
  console.error(`Extracted ${count} models; missing: ${missing.join(', ') || 'none'}. This does not look like the Furniture Kit zip.`);
  process.exit(1);
}
console.log(`Extracted ${count} GLB models to ${MODELS}`);
