import { readFileSync } from 'node:fs';

/** Read mounted secrets without putting their values in arguments or logs. */
export function loadSecretFiles(files, environment = process.env) {
  for (const [name, file] of files) {
    const value = readFileSync(file, 'utf8').replace(/\r?\n$/, '');
    if (!value || /[\r\n\0]/.test(value)) throw new Error(`Invalid secret file for ${name}`);
    environment[name] = value;
  }
}

export function emailSecretFiles(environment = process.env) {
  if (environment.HOROSA_EMAIL_OTP_ENABLED !== '1') return [];
  const provider = environment.HOROSA_EMAIL_PROVIDER ?? 'cloudflare';
  const hmac = ['HOROSA_EMAIL_OTP_SECRET', '/run/horosa-secrets/email-otp-hmac'];
  if (provider === 'resend') return [hmac, ['HOROSA_EMAIL_RESEND_TOKEN', '/run/horosa-secrets/email-resend-token']];
  if (provider === 'cloudflare') return [hmac,
    ['HOROSA_EMAIL_CLOUDFLARE_ACCOUNT_ID', '/run/horosa-secrets/cloudflare-email-account'],
    ['HOROSA_EMAIL_CLOUDFLARE_TOKEN', '/run/horosa-secrets/cloudflare-email-token']];
  throw new Error('Invalid HOROSA_EMAIL_PROVIDER');
}
