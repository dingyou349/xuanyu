import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGateway, loadGatewayConfig } from './gateway.mjs';
import {
  discoverHealthyEndpoint,
  parseFallbackRangeEnv,
  parseToggleEnv,
  removeEndpointIfOwned,
  writeEndpointAtomic,
} from '../../scripts/lib/runtime-endpoints.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function listenWithFallback(server, preferredPort, {
  host = '127.0.0.1',
  fallback = true,
  range = 20,
  allowEphemeral = true,
} = {}) {
  const tryListen = port => new Promise((resolve, reject) => {
    const onError = err => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });

  const isConflict = err => err?.code === 'EADDRINUSE' || err?.code === 'EACCES';
  try {
    const port = await tryListen(preferredPort);
    return { port, preferredPort, drifted: port !== preferredPort };
  } catch (err) {
    if (!isConflict(err) || !fallback) throw err;
    let lastErr = err;
    const maxCandidate = Math.min(65535, preferredPort + Math.max(0, Number(range) || 0));
    for (let candidate = preferredPort + 1; candidate <= maxCandidate; candidate++) {
      try {
        const port = await tryListen(candidate);
        return { port, preferredPort, drifted: port !== preferredPort };
      } catch (cErr) {
        if (!isConflict(cErr)) throw cErr;
        lastErr = cErr;
      }
    }
    if (allowEphemeral) {
      const port = await tryListen(0);
      return { port, preferredPort, drifted: port !== preferredPort };
    }
    throw lastErr;
  }
}

async function main() {
  const config = loadGatewayConfig();
  const discoveryEnabled = parseToggleEnv(process.env.XUANYU_ENDPOINT_DISCOVERY, true);
  const fallback = parseToggleEnv(process.env.XUANYU_PORT_FALLBACK, true);
  const range = parseFallbackRangeEnv(process.env.XUANYU_PORT_FALLBACK_RANGE, 20);
  const allowEphemeral = parseToggleEnv(process.env.XUANYU_PORT_FALLBACK_EPHEMERAL, true);

  const server = createGateway({
    ...config,
    ...(discoveryEnabled ? {
      resolveUpstreamOrigin: async (kind, current) => {
        if (kind === 'rust') {
          const hit = await discoverHealthyEndpoint(REPO_ROOT, 'rust', config.rustOrigin);
          return hit && hit.origin !== current ? hit.origin : hit?.origin ?? null;
        }
        const hit = await discoverHealthyEndpoint(REPO_ROOT, 'xuanyu-cloud', config.cloudOrigin);
        return hit?.origin ?? null;
      },
    } : {}),
  });

  const bound = await listenWithFallback(server, config.port, { host: '127.0.0.1', fallback, range, allowEphemeral });
  if (bound.drifted) {
    console.warn(`[gateway] Preferred port ${bound.preferredPort} was unavailable; listening at http://127.0.0.1:${bound.port}`);
  } else {
    console.log(`Backend gateway listening at http://127.0.0.1:${bound.port}`);
  }

  const endpointFile = process.env.XUANYU_ENDPOINT_FILE?.trim();
  const instanceId = randomUUID();
  if (endpointFile) {
    writeEndpointAtomic(endpointFile, {
      schema: 1,
      service: 'gateway',
      instanceId,
      pid: process.pid,
      startedAt: new Date().toISOString(),
      workspace: REPO_ROOT,
      bindAddress: '127.0.0.1',
      preferredPort: bound.preferredPort,
      port: bound.port,
      origin: `http://127.0.0.1:${bound.port}`,
      drifted: bound.drifted,
    });
  }

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    if (endpointFile) removeEndpointIfOwned(endpointFile, { instanceId, pid: process.pid });
    server.close(() => { process.exitCode = 0; });
  };
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, shutdown);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  main().catch(error => {
    console.error(`[gateway] Startup failed: ${error?.message ?? error}`);
    process.exitCode = 1;
  });
}
