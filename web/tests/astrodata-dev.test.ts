import { Readable, Writable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer, type HmrContext, type ModuleNode, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { astrodataDevelopment } from '../scripts/astrodata-development';

let server: ViteDevServer;
const transformations: { url: string; originalUrl: string | undefined }[] = [];

beforeAll(async () => {
  // Exercise the real middleware without loading unrelated production plugins
  // into a second Vite server inside the test worker.
  server = await createServer({
    configFile: false,
    plugins: [astrodataDevelopment()],
    server: { middlewareMode: true, hmr: false, ws: false, preTransformRequests: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
  });
  // Vite owns its HTML transformation. The browser integration was exercised
  // separately; here we verify what our middleware passes to that boundary.
  server.transformIndexHtml = async (url, html, originalUrl) => {
    transformations.push({ url, originalUrl });
    return html;
  };
});

afterAll(async () => { await server?.close(); });

async function request(url: string): Promise<{ status: number; body: string }> {
  const req = Object.assign(new Readable({ read() { this.push(null); } }), {
    method: 'GET', url, originalUrl: url, headers: { accept: 'text/html' },
  });
  const chunks: Buffer[] = [];
  const headers = new Map<string, string | number | string[]>();
  const res = Object.assign(new Writable({
    write(chunk, _encoding, done) { chunks.push(Buffer.from(chunk)); done(); },
  }), {
    statusCode: 200,
    setHeader(name: string, value: string | number | string[]) { headers.set(name.toLowerCase(), value); return this; },
    getHeader(name: string) { return headers.get(name.toLowerCase()); },
    removeHeader(name: string) { headers.delete(name.toLowerCase()); },
    writeHead(status: number, values: Record<string, string>) {
      this.statusCode = status;
      for (const [name, value] of Object.entries(values ?? {})) this.setHeader(name, value);
      return this;
    },
  });
  await new Promise<void>((resolve, reject) => {
    res.on('finish', resolve);
    res.on('error', reject);
    server.middlewares(req as never, res as never, (error?: Error) => reject(error ?? new Error('request fell through')));
  });
  return { status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') };
}

it('loads the live controls module before the Astrodata page initializes', async () => {
  const page = await request('/astrodata/index.html?theme=moonlit');
  expect(page.status).toBe(200);
  expect(page.body.includes('/src/database/AstrodataControls.tsx')).toBe(true);
  expect(transformations).toEqual([{ url: '/astrodata/index.html', originalUrl: '/astrodata/index.html?theme=moonlit' }]);
  expect(page.body).toContain('<script type="module">');
  expect(page.body.indexOf('/src/database/AstrodataControls.tsx')).toBeLessThan(page.body.indexOf('<script type="module">'));
  expect(page.body.includes('<script src="controls.js"></script>')).toBe(false);
  const controls = await readFile(new URL('../src/database/AstrodataControls.tsx', import.meta.url), 'utf8');
  expect(controls.includes('@/styles/modules/astrodata/astrodata-frame.css')).toBe(true);
  expect(page.body).not.toContain('href="controls.css"');
});

it('reloads the database page for controls and shared dependencies only', async () => {
  const handler = astrodataDevelopment().handleHotUpdate as (context: HmrContext) => Promise<ModuleNode[] | void> | ModuleNode[] | void;
  const controlsFile = fileURLToPath(new URL('../src/database/AstrodataControls.tsx', import.meta.url));
  const controls = { file: controlsFile, importers: new Set() } as unknown as ModuleNode;
  const shared = { file: '/shared/input.tsx', importers: new Set([controls]) } as unknown as ModuleNode;
  const stylesheet = { file: '/shared/tokens.css', type: 'css', importers: new Set([controls]) } as unknown as ModuleNode;
  const unrelated = { file: '/unrelated.ts', importers: new Set() } as unknown as ModuleNode;
  const send = vi.fn();
  const update = (file: string, modules: ModuleNode[]) => handler({ file, modules, server: { ws: { send } } } as unknown as HmrContext);

  expect(await update(controlsFile, [controls])).toEqual([]);
  expect(send).toHaveBeenCalledWith({ type: 'full-reload', path: '/astrodata/index.html' });
  send.mockClear();
  expect(await update(shared.file!, [shared])).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
  send.mockClear();
  expect(await update(stylesheet.file!, [stylesheet])).toBeUndefined();
  expect(await update(unrelated.file!, [unrelated])).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});
