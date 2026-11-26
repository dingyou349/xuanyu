import { emailSecretFiles, loadSecretFiles } from './secret-files.mjs';

// Secrets are mounted as files and never passed in container arguments.
const secretFiles = [
  ["HOROSA_JWT_SECRET", "/run/horosa-secrets/jwt"],
  ["HOROSA_CORE_SIGNATURE_KEY", "/run/horosa-secrets/core"],
  ["HOROSA_AI_DATABASE_PASSWORD", "/run/horosa-secrets/database"],
  ["HOROSA_AI_API_KEY", "/run/horosa-secrets/axonhub"],
];
if (process.env.HOROSA_AI_TRIAL_ENABLED === "1") secretFiles.push(
  ["HOROSA_TURNSTILE_SECRET", "/run/horosa-secrets/turnstile"],
  ["HOROSA_TRIAL_HMAC_SECRET", "/run/horosa-secrets/trial-hmac"],
);
if (process.env.HOROSA_AI_INTERNAL_PORT) secretFiles.push(
  ["HOROSA_AI_INTERNAL_SECRET", "/run/horosa-secrets/ai-internal"],
  ["HOROSA_AI_POLICY_HMAC_SECRET", "/run/horosa-secrets/ai-policy"],
);
for (const provider of ["github", "google", "discord", "qq", "linuxdo"]) {
  const prefix = `HOROSA_${provider.toUpperCase()}_OAUTH_`;
  if (process.env[prefix + "ENABLED"] === "1" && process.argv[2] !== "--adopt-provider-registry") {
    secretFiles.push(
      [prefix + "CLIENT_ID", `/run/horosa-secrets/${provider}-client-id`],
      [prefix + "CLIENT_SECRET", `/run/horosa-secrets/${provider}-client-secret`],
    );
  }
}
if (process.argv[2] !== "--adopt-provider-registry") secretFiles.push(...emailSecretFiles());
loadSecretFiles(secretFiles);

if (process.argv[2] === '--adopt-provider-registry') {
  process.env.HOROSA_AI_INTERNAL_ORIGIN = 'http://127.0.0.1:18096';
  process.argv.splice(2, 1);
  await import('./dist/ai/providerAdoptCli.js');
} else {
  await import("./dist/main.js");
}
