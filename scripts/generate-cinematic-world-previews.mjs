import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

// Use the mobile hero screenshots produced by tests/cinematic-worlds.spec.ts.
const directory = process.argv[2] || '/tmp';
const designs = JSON.parse(fs.readFileSync('src/lib/cinematic-world-designs.json', 'utf8'));
for (const design of designs) {
  const source = path.join(directory, `qw-world-${design.slug}-390-hero.png`);
  await sharp(source).resize(600, 800, { fit: 'cover', position: 'centre' }).webp({ quality: 86 }).toFile(`public/templates/cinematic/previews/${design.slug}.webp`);
}
console.log(`Generated ${designs.length} catalog previews from tested QuickWeds pages.`);
