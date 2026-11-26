import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { createProviderCrypto } from './providerCrypto.js';

const failed = () => new Error('Provider keyring unavailable or invalid');
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw failed();
  return value as Record<string, unknown>;
}
function keys(value: unknown): Record<string, Buffer> {
  const source = object(value), entries = Object.entries(source);
  if (!entries.length || entries.length > 16) throw failed();
  const result: Record<string, Buffer> = Object.create(null) as Record<string, Buffer>;
  for (const [id, encoded] of entries) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || typeof encoded !== 'string' || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw failed();
    const key = Buffer.from(encoded, 'base64url');
    if (key.length !== 32 || key.toString('base64url') !== encoded) throw failed();
    result[id] = key;
  }
  return result;
}

/** Explicit mounted file only; a missing or malformed keyring is never replaced. */
export function loadProviderCrypto(env: NodeJS.ProcessEnv = process.env): ReturnType<typeof createProviderCrypto> | undefined {
  const path = env.HOROSA_AI_PROVIDER_KEYRING_FILE?.trim();
  if (!path) return undefined;
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW));
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size < 1 || stat.size > 65_536 || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) throw failed();
    const value = object(JSON.parse(readFileSync(fd, 'utf8')));
    const fields = ['version','currentEncryptionKeyId','encryptionKeys','currentCommandKeyId','commandKeys'];
    if (value.version !== 1 || Object.keys(value).some(name => !fields.includes(name)) ||
      typeof value.currentEncryptionKeyId !== 'string' || typeof value.currentCommandKeyId !== 'string') throw failed();
    return createProviderCrypto({ currentEncryptionKeyId: value.currentEncryptionKeyId, encryptionKeys: keys(value.encryptionKeys),
      currentCommandKeyId: value.currentCommandKeyId, commandKeys: keys(value.commandKeys) });
  } catch { throw failed(); }
  finally { if (fd !== undefined) closeSync(fd); }
}
