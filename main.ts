import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const screenshots = join(root, 'screenshots');
const screenshotMaxBytes = 262144;
const shots = readdirSync(screenshots, { withFileTypes: true });
if (shots.length < 3 || shots.length > 4) {
  throw new Error('Supply three or four files in screenshots/.');
}
for (const shot of shots) {
  if (!shot.isFile() || !/^[A-Za-z0-9_][A-Za-z0-9._-]*\.(?:png|jpe?g)$/i.test(shot.name)) {
    throw new Error(`Invalid screenshot filename: ${shot.name}`);
  }
  if (statSync(join(screenshots, shot.name)).size > screenshotMaxBytes) {
    throw new Error(`Screenshot exceeds 256 KiB: ${shot.name}`);
  }
}

mkdirSync(output, { recursive: true });
cpSync(join(root, 'game'), join(output, 'game'), { recursive: true });
cpSync(screenshots, join(output, 'screenshots'), { recursive: true });
const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: screenshotMaxBytes },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
});
if (Buffer.byteLength(dossier) > 1572864) throw new Error('Dossier exceeds 1.5 MiB.');
writeFileSync(join(output, 'dossier.json'), dossier);
