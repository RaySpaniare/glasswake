import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const screenshots = join(root, 'screenshots');
const shots = readdirSync(screenshots, { withFileTypes: true });
if (shots.length < 3 || shots.length > 4 || shots.some(shot => !shot.isFile())) {
  throw new Error('Supply three or four gameplay screenshots.');
}

mkdirSync(output, { recursive: true });
cpSync(join(root, 'game'), join(output, 'game'), { recursive: true });
cpSync(screenshots, join(output, 'screenshots'), { recursive: true });
const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
});
if (Buffer.byteLength(dossier) > 1572864) throw new Error('Dossier exceeds 1.5 MiB.');
writeFileSync(join(output, 'dossier.json'), dossier);
