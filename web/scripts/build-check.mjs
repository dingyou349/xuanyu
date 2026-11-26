import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { ASTRODATA_PAGE, astrodataControlPaths } from './public-web-manifest.mjs';

const webDirectory = fileURLToPath(new URL('..', import.meta.url));

export async function checkWebBuild(root = webDirectory) {
  const built = await build({
    root,
    mode: 'production',
    logLevel: 'warn',
    build: { write: false, minify: false, cssMinify: false },
  });
  const outputs = [built].flat().flatMap((group) => group.output);
  const assets = new Set(outputs.filter((file) => file.type === 'asset').map((file) => file.fileName));
  if (!assets.has('index.html') || !assets.has('sw.js') ||
      !outputs.some((file) => file.type === 'chunk' && file.isEntry) ||
      ![...assets].some((file) => file.endsWith('.css'))) {
    throw new Error('Vite 输出缺少 index.html、入口 JS、CSS 或 sw.js。');
  }
  const database = outputs.find(file => file.type === 'asset' && file.fileName === ASTRODATA_PAGE);
  if (typeof database?.source !== 'string' || astrodataControlPaths(database.source).some(name => !assets.has(name))) {
    throw new Error('Vite 输出缺少名人库 HTML 或对应的控件资源。');
  }
  return outputs.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = performance.now();
  try {
    const count = await checkWebBuild();
    console.log(`Web 构建检查通过，内存中生成 ${count} 个输出，耗时 ${((performance.now() - started) / 1000).toFixed(2)} 秒。`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
