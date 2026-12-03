// RAINLINE GP — the hand-in program (Node 22, standard library only). The game
// is this directory's game/ folder, plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library and no network
// request), and this program hands it in: it copies game/ and screenshots/ from
// beside this file to the output directory and writes dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output and
// OUT_DIR is the fallback when MAKEFUN_OUTPUT_DIR is not set:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or a
// path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(listProblems(out));
  process.exitCode = 1;
}

// A plain-English list of what buildDossier would refuse, so a failed local
// run says what to fix instead of only the first refusal.
function listProblems(dir) {
  const found = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const countTree = (path) => {
    let entries = 0;
    let bytes = 0;
    const stack = [path];
    while (stack.length > 0) {
      const cur = stack.pop();
      for (const e of readdirSync(cur, { withFileTypes: true })) {
        entries += 1;
        const full = join(cur, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (e.isFile()) bytes += lstatSync(full).size;
        else found.push(`dossier: ${full} is not a plain file or directory`);
      }
    }
    return { entries, bytes };
  };
  try {
    const t = countTree(gameDir);
    if (t.entries > 993) found.push(`dossier cap: game/ has ${t.entries} files and directories (max 993)`);
    if (t.bytes > 50331648) found.push(`dossier cap: game/ is ${t.bytes} bytes (max 50331648)`);
    if (!existsSync(join(gameDir, 'index.html'))) found.push('dossier: game/index.html is missing');
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  try {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  } catch {
    found.push('dossier: screenshots/ cannot be read');
  }
  return found.length > 0 ? found.map((l) => `  ${l}`).join('\n') : '  (no further problems found by this listing)';
}
