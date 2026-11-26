import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface ProviderKeyIdentity {
  readonly providerId: string;
  readonly connectionId: string;
  readonly baseUrl: string;
}
export interface StoredProviderKey {
  readonly keyId: string;
  readonly nonce: string;
  readonly ciphertext: string;
  readonly tag: string;
}
export interface SignedProviderCommand { readonly keyId: string; readonly digest: string }
export interface ProviderKeyring {
  readonly currentEncryptionKeyId: string;
  readonly encryptionKeys: Readonly<Record<string, Buffer>>;
  readonly currentCommandKeyId: string;
  readonly commandKeys: Readonly<Record<string, Buffer>>;
}

const unavailable = () => new Error('Provider credential protection unavailable');
const idPattern = /^[A-Za-z0-9_-]{1,80}$/;

function keyCopy(source: Readonly<Record<string, Buffer>>, current: string): Map<string, Buffer> {
  const keys = new Map<string, Buffer>();
  for (const [id, key] of Object.entries(source)) {
    if (!idPattern.test(id) || !Buffer.isBuffer(key) || key.length !== 32) throw unavailable();
    keys.set(id, Buffer.from(key));
  }
  if (!keys.has(current)) throw unavailable();
  return keys;
}
function metadata(identity: ProviderKeyIdentity): Buffer {
  if (!identity || [identity.providerId, identity.connectionId, identity.baseUrl].some(value =>
    typeof value !== 'string' || value.length < 1 || value.length > 2048 || /[\x00-\x1f\x7f]/.test(value))) throw unavailable();
  return Buffer.from(JSON.stringify(['horosa-provider-key-v1', identity.providerId, identity.connectionId, identity.baseUrl]), 'utf8');
}
function decode(value: string, max: number): Buffer {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value) || value.length > Math.ceil(max * 4 / 3) + 2) throw unavailable();
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.length > max || bytes.toString('base64url') !== value) throw unavailable();
  return bytes;
}
function canonical(value: unknown, seen = new Set<object>()): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (typeof value !== 'object') throw unavailable();
  if (seen.has(value)) throw unavailable();
  seen.add(value);
  try {
    if (Array.isArray(value)) return `[${value.map(item => canonical(item, seen)).join(',')}]`;
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw unavailable();
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().map(name => `${JSON.stringify(name)}:${canonical(object[name], seen)}`).join(',')}}`;
  } finally { seen.delete(value); }
}
function keyOf(keys: Map<string, Buffer>, id: string): Buffer {
  const key = keys.get(id);
  if (!key) throw unavailable();
  return key;
}

/** Never serialize this object or expose its inputs in errors, logs, or responses. */
export function createProviderCrypto(keyring: ProviderKeyring) {
  const encryption = keyCopy(keyring.encryptionKeys, keyring.currentEncryptionKeyId);
  const commands = keyCopy(keyring.commandKeys, keyring.currentCommandKeyId);
  for (const encryptionKey of encryption.values()) for (const commandKey of commands.values())
    if (encryptionKey.equals(commandKey)) throw unavailable();
  function seal(identity: ProviderKeyIdentity, plaintext: string): StoredProviderKey {
    if (typeof plaintext !== 'string' || !plaintext || Buffer.byteLength(plaintext) > 8192 || /[\x00-\x1f\x7f]/.test(plaintext)) throw unavailable();
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', keyOf(encryption, keyring.currentEncryptionKeyId), nonce);
    cipher.setAAD(metadata(identity));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return { keyId: keyring.currentEncryptionKeyId, nonce: nonce.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'), tag: cipher.getAuthTag().toString('base64url') };
  }
  function open(identity: ProviderKeyIdentity, stored: StoredProviderKey): string {
    try {
      const nonce = decode(stored.nonce, 12), tag = decode(stored.tag, 16), ciphertext = decode(stored.ciphertext, 8192);
      if (nonce.length !== 12 || tag.length !== 16 || ciphertext.length === 0) throw unavailable();
      const decipher = createDecipheriv('aes-256-gcm', keyOf(encryption, stored.keyId), nonce);
      decipher.setAAD(metadata(identity));
      decipher.setAuthTag(tag);
      return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat([decipher.update(ciphertext), decipher.final()]));
    } catch { throw unavailable(); }
  }
  function digest(actor: string, operation: string, body: unknown, keyId: string): Buffer {
    if (!actor || !operation || actor.length > 256 || operation.length > 128) throw unavailable();
    return createHmac('sha256', keyOf(commands, keyId)).update('horosa-provider-command-v1\0')
      .update(canonical([actor, operation, body])).digest();
  }
  function signCommand(actor: string, operation: string, body: unknown): SignedProviderCommand {
    const keyId = keyring.currentCommandKeyId;
    return { keyId, digest: digest(actor, operation, body, keyId).toString('hex') };
  }
  function verifyCommand(actor: string, operation: string, body: unknown, signed: SignedProviderCommand): boolean {
    if (!signed || typeof signed.digest !== 'string' || !/^[a-f0-9]{64}$/.test(signed.digest)) return false;
    const expected = digest(actor, operation, body, signed.keyId);
    return timingSafeEqual(expected, Buffer.from(signed.digest, 'hex'));
  }
  return { seal, open, signCommand, verifyCommand };
}
