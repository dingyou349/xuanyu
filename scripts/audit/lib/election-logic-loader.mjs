import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The ported source mixes JS and extensionless TS imports. Bundle in memory so
// the audit can run directly in Node against the same engine used by the UI.
export async function loadElectionAuditLogic() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  const webRequire = createRequire(path.join(root, 'web/package.json'));
  // Vite declares esbuild as a dependency; resolve from Vite rather than
  // assuming a transitive package was hoisted into the web workspace.
  const viteRequire = createRequire(webRequire.resolve('vite'));
  const { build } = viteRequire('esbuild');
  const result = await build({
    stdin: {
      resolveDir: path.join(root, 'web/src'),
      sourcefile: 'election-audit-entry.js',
      contents: `export { runElection } from './platform/election/electionEngine.js';
export { ELECTION_TOPICS } from './platform/election/electionTopics.js';
export { WEST_SCHOOL_ORDER } from './platform/election/westernSchools.js';
export { ELECTION_PARAM_SPEC } from './platform/election/electionParams.js';`,
    },
    bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`);
}
