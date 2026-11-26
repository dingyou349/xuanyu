import { emailSecretFiles, loadSecretFiles } from './secret-files.mjs';

const secretFiles = [
  ['HOROSA_JWT_SECRET', '/run/horosa-secrets/jwt'],
  ['HOROSA_AI_DATABASE_PASSWORD', '/run/horosa-secrets/database'],
  ...emailSecretFiles(),
];
if (process.env.HOROSA_AI_INTERNAL_ORIGIN) {
  secretFiles.push(['HOROSA_AI_INTERNAL_SECRET', '/run/horosa-secrets/ai-internal']);
}
loadSecretFiles(secretFiles);
await import('./dist/console/main.js');
