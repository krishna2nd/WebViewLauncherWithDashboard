// Copies the Vite output into the Android asset loader root.
// Run by `npm run build`; safe to run when the Android folder is absent.
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '../dist');
const target = resolve(here, '../../app/src/main/assets/web');

try {
  await stat(dist);
} catch {
  console.error('dist/ is missing. Run `vite build` first.');
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(dist, target, { recursive: true });
console.log(`Copied web bundle -> ${target}`);
