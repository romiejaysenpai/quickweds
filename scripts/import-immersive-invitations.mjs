/** Rebuild local decorative scenes without source scripts, portraits or event details. */
import fs from 'node:fs/promises';
import sharp from 'sharp';

const destination = 'public/templates/cinematic/immersive';
await fs.mkdir(destination, { recursive: true });
const records = [];
const scenes = [
  ['velvet-coronation', 'royal', 'palace'],
  ['candlelight-passage', 'lumiere', 'walk'],
  ['firefly-vows', 'jardin', 'garden'],
  ['azure-reverie', 'celeste', 'como'],
];

for (const [slug, folder, stem] of scenes) {
  // The manor film includes reference people. Only the empty room is imported.
  for (const extension of slug === 'candlelight-passage' ? ['jpg'] : ['jpg', 'mp4']) {
    const source = slug === 'candlelight-passage'
      ? 'https://theroyalinvite.com/templates/lumiere/media/venue.jpg'
      : `https://theroyalinvite.com/templates/${folder}/media/${stem}-hero.${extension}`;
    const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error(`Scene fetch failed (${response.status}): ${source}`);
    let bytes = Buffer.from(await response.arrayBuffer());
    if (extension === 'jpg') {
      bytes = await sharp(bytes).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    }
    const local = `/templates/cinematic/immersive/${slug}.${extension === 'jpg' ? 'webp' : extension}`;
    await fs.writeFile(`public${local}`, bytes);
    records.push({ source, local, bytes: bytes.length, purpose: 'Decorative scene only; no reference wedding details or photographs' });
  }
}

for (const name of ['book-still.jpg', 'book-open-sm.mp4', 'page.jpg']) {
  const source = `https://jovela.app/designs/storybook-castle/${name}`;
  const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(`Storybook fetch failed (${response.status}): ${source}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const local = `/templates/cinematic/immersive/${name}`;
  await fs.writeFile(`public${local}`, bytes);
  records.push({ source, local, bytes: bytes.length, purpose: 'Decorative storybook artwork' });
}
await fs.writeFile(`${destination}/provenance.json`, `${JSON.stringify(records, null, 2)}\n`);
