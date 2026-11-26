import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { normalizePath } from 'vite';
import type { ModuleNode, Plugin } from 'vite';

const taskWebDirectory = fileURLToPath(new URL('..', import.meta.url));

// The offline database is a static document in production. During development
// load its controls through Vite so edits are visible without rebuilding the
// production IIFE or restarting the server.
export function astrodataDevelopment(): Plugin {
  const controlsFile = normalizePath(path.join(taskWebDirectory, 'src/database/AstrodataControls.tsx'));
  return {
    name: 'horosa-astrodata-development',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = (request.url ?? '').split('?', 1)[0];
        if (request.method !== 'GET' || !['/astrodata/', '/astrodata/index.html'].includes(pathname)) return next();
        try {
          const original = await readFile(path.join(taskWebDirectory, 'public/astrodata/index.html'), 'utf8');
          const productionScripts = '<script src="controls.js"></script>\r\n<script>';
          const productionScriptsLf = productionScripts.replaceAll('\r\n', '\n');
          const marker = original.includes(productionScripts) ? productionScripts : productionScriptsLf;
          const stylesheet = '<link rel="stylesheet" href="controls.css">';
          if (!original.includes(marker) || !original.includes(stylesheet)) {
            throw new Error('Astrodata stylesheet or initialization scripts are missing or reordered');
          }
          // The controls module imports the stylesheet in dev, so Vite can update
          // it with the same pipeline used by the production offline bundle.
          const page = original.replace(stylesheet, '').replace(marker,
            '<script type="module" src="/src/database/AstrodataControls.tsx"></script>\n<script type="module">');
          const html = await server.transformIndexHtml('/astrodata/index.html', page, request.originalUrl);
          response.statusCode = 200;
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          response.end(html);
        } catch (error) { next(error); }
      });
    },
    handleHotUpdate({ file, modules, server }) {
      const seen = new Set<ModuleNode>();
      const importsControls = (module: ModuleNode): boolean => {
        if (seen.has(module)) return false;
        seen.add(module);
        return (module.file !== null && normalizePath(module.file) === controlsFile) || [...module.importers].some(importsControls);
      };
      const controlsChanged = normalizePath(file) === controlsFile;
      if (controlsChanged || modules.some((module) => module.type !== 'css' && importsControls(module))) {
        // Its initialization script keeps callbacks and state outside the component tree;
        // reload this document rather than mixing old callbacks with new roots.
        server.ws.send({ type: 'full-reload', path: '/astrodata/index.html' });
        // The entry has side effects, so evaluating it once more before the
        // reload would create duplicate roots. Shared dependencies still
        // propagate HMR normally to the main application.
        if (controlsChanged) return [];
      }
    },
  };
}

