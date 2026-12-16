import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { optimizeDeps, resolveConfig } from 'vite';

it('scans the real application and prebundles Base UI for development', async () => {
  const config = await resolveConfig({
    cacheDir: path.resolve('node_modules/.cache/xuanyu-vite-compat'),
    optimizeDeps: { entries: ['index.html'], include: ['@base-ui/react/dialog'] },
  }, 'serve');
  const metadata = await optimizeDeps(config, true);
  expect(metadata.optimized['@base-ui/react/dialog']).toBeDefined();
  const chunks = await Promise.all(
    [...Object.values(metadata.optimized), ...Object.values(metadata.chunks)]
      .map((entry) => readFile(entry.file, 'utf8')),
  );
  const focusChunk = chunks.find((code) => code.includes('previouslyFocusedElements.push'));
  expect(focusChunk).toMatch(/typeof WeakRef\s*===\s*["']function["']/);
  expect(focusChunk).toMatch(/deref:\s*\(\)\s*=>\s*element/);
}, 30000);
