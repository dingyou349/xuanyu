import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
await build({
  root, configFile: false, publicDir: false, mode: 'production',
  resolve: { alias: { '@': path.join(root, 'src') } },
  ssr: { noExternal: true },
  build: {
    ssr: path.join(root, 'src/headless/index.ts'),
    target: 'node26',
    outDir: path.resolve(root, '../backend/cloud-node/dist/headless/web-runtime'),
    emptyOutDir: true,
    rollupOptions: { output: { codeSplitting: false, entryFileNames: 'index.js' } },
  },
});
