import { build } from 'esbuild';
import { resolve } from 'node:path';

await build({
  entryPoints: ['src/server.ts', 'src/worker.ts', 'src/telegram-cli.ts'],
  outdir: 'dist',
  bundle: true,
  packages: 'external',
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  alias: { '@esi/shared': resolve('../../packages/shared/src/index.ts') },
});
