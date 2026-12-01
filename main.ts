// Emberfall Isle — the hand-in program (Node 22, standard library only).
//
// The game itself is plain static files under game/ and its screenshots under
// screenshots/. This program copies both into the output directory and writes
// /output/dossier.json with the vendored make.fun library, which is the
// summary the judge reads. It writes the same bytes on every run: the copy is
// a plain file copy and the dossier is built from the files alone.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The gate's own caps for a game entry: the dossier text, the screenshots,
// and the game tree. buildDossier enforces them; the checks below report
// every problem at once when it refuses, instead of only the first.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { files: number; bytes: number; entries: number } {
  let files = 0, bytes = 0, entries = 0;
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      entries++;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { files++; bytes += statSync(p).size; }
    }
  };
  walk(dir);
  return { files, bytes, entries };
}

function shotProblems(dir: string): string[] {
  const found: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) return ['screenshots/ is missing'];
  const names = readdirSync(shotsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length < 3) found.push(`screenshots/ holds ${names.length} images (need 3 or 4)`);
  if (names.length > DOSSIER_MAX_IMAGES) found.push(`screenshots/ holds ${names.length} images (max ${DOSSIER_MAX_IMAGES})`);
  for (const name of names) {
    const p = join(shotsDir, name);
    const size = statSync(p).size;
    if (size > DOSSIER_MAX_BYTES) found.push(`screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
    const head = readFileSync(p).subarray(0, 3);
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) found.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return found;
}

function gameProblems(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) found.push('game/index.html is missing');
  if (!existsSync(gameDir)) return [...found, 'game/ is missing'];
  const { bytes, entries } = countTree(gameDir);
  if (entries > caps.game_max_files!) found.push(`game/ has ${entries} files and directories (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes!) found.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  return found;
}

// Copy game/ and screenshots/ fresh, then write the dossier from them.
mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = [...gameProblems(outDir), ...shotProblems(outDir)];
  console.error('main.ts: no dossier.json written — buildDossier refuses this entry:');
  for (const p of problems) console.error(`  ${p}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  const game = countTree(join(outDir, 'game'));
  const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
  console.log(`main.ts: wrote ${outDir}/dossier.json (${dossierBytes} bytes)`);
  console.log(`main.ts: game/ ${game.files} files, ${game.bytes} bytes; screenshots: ${shots.join(', ')}`);
}
