import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const publicDir = new URL('../public/', import.meta.url);
const mobileDir = new URL('./www/', import.meta.url);
await rm(mobileDir, { recursive: true, force: true });
await mkdir(mobileDir, { recursive: true });
await cp(publicDir, mobileDir, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('./platform.js', import.meta.url))],
  outfile: fileURLToPath(new URL('./platform.js', mobileDir)),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome120', 'safari17'],
  legalComments: 'linked',
});
console.log('Bundled the Click & Keep mobile interface and native plugins.');
