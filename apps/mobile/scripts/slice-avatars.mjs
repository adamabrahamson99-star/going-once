// Slices the 5 x 5 generated avatar atlas into the 24 stable avatar assets used by the app.
// Run from the repository root: node apps/mobile/scripts/slice-avatars.mjs
import Jimp from 'jimp-compact';
import { stdout } from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const atlasUrl = new URL('../assets/table/avatars-atlas.png', import.meta.url);
const atlas = await Jimp.read(fileURLToPath(atlasUrl));
const columns = 5;
const rows = 5;

for (let index = 0; index < 24; index += 1) {
  const column = index % columns;
  const row = Math.floor(index / columns);
  const left = Math.round((column * atlas.bitmap.width) / columns);
  const top = Math.round((row * atlas.bitmap.height) / rows);
  const right = Math.round(((column + 1) * atlas.bitmap.width) / columns);
  const bottom = Math.round(((row + 1) * atlas.bitmap.height) / rows);
  const output = fileURLToPath(new URL(`../assets/table/${index}.png`, import.meta.url));
  // The generated guide grid has a few anti-aliased color pixels exactly on cell boundaries.
  const horizontalInset = 4;
  const verticalInset = 16;

  await atlas
    .clone()
    .crop(
      left + horizontalInset,
      top + verticalInset,
      right - left - horizontalInset * 2,
      bottom - top - verticalInset * 2,
    )
    .contain(128, 128)
    .writeAsync(output);
}

stdout.write(`Sliced 24 costumed animal avatars from ${atlas.bitmap.width}x${atlas.bitmap.height} atlas.\n`);
