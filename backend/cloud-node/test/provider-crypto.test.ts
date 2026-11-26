import { describe, expect, it } from 'vitest';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';

const keyring = {
  currentEncryptionKeyId: 'enc-v2',
  encryptionKeys: { 'enc-v1': Buffer.alloc(32, 17), 'enc-v2': Buffer.alloc(32, 34) },
  currentCommandKeyId: 'cmd-v2',
  commandKeys: { 'cmd-v1': Buffer.alloc(32, 51), 'cmd-v2': Buffer.alloc(32, 68) },
};
const identity = { providerId: 'provider-a', connectionId: 'connection-1', baseUrl: 'https://api.example.test/v1' };
const secret = 'synthetic-provider-key-only-for-test';

describe('provider credential protection', () => {
  it('encrypts independently and binds the key to its provider, connection and complete address', () => {
    const crypto = createProviderCrypto(keyring);
    const first = crypto.seal(identity, secret);
    const second = crypto.seal(identity, secret);
    expect(first.nonce).not.toEqual(second.nonce);
    expect(JSON.stringify(first)).not.toContain(secret);
    expect(crypto.open(identity, first)).toBe(secret);
    expect(() => crypto.open({ ...identity, providerId: 'provider-b' }, first)).toThrow();
    expect(() => crypto.open({ ...identity, connectionId: 'connection-2' }, first)).toThrow();
    expect(() => crypto.open({ ...identity, baseUrl: 'https://api.example.test/v2' }, first)).toThrow();
    const damaged = { ...first, ciphertext: first.ciphertext.slice(0, -1) + (first.ciphertext.endsWith('A') ? 'B' : 'A') };
    expect(() => crypto.open(identity, damaged)).toThrow();
  });

  it('retains old keys for reading and fails rather than using a different key version', () => {
    const old = createProviderCrypto({ ...keyring, currentEncryptionKeyId: 'enc-v1' });
    const saved = old.seal(identity, secret);
    expect(createProviderCrypto(keyring).open(identity, saved)).toBe(secret);
    const withoutOld = createProviderCrypto({ ...keyring, encryptionKeys: { 'enc-v2': keyring.encryptionKeys['enc-v2'] } });
    expect(() => withoutOld.open(identity, saved)).toThrow();
  });

  it('authenticates command contents and actor while allowing old-key replay after rotation', () => {
    const old = createProviderCrypto({ ...keyring, currentCommandKeyId: 'cmd-v1' });
    const command = { baseUrl: identity.baseUrl, apiKey: secret, reason: '新增服务', timeoutMs: 60000 };
    const signed = old.signCommand('admin-a', 'provider-create', command);
    const rotated = createProviderCrypto(keyring);
    expect(JSON.stringify(signed)).not.toContain(secret);
    expect(rotated.verifyCommand('admin-a', 'provider-create', command, signed)).toBe(true);
    expect(rotated.verifyCommand('admin-b', 'provider-create', command, signed)).toBe(false);
    expect(rotated.verifyCommand('admin-a', 'provider-update', command, signed)).toBe(false);
    expect(rotated.verifyCommand('admin-a', 'provider-create', { ...command, apiKey: 'different' }, signed)).toBe(false);
    const withoutOld = createProviderCrypto({ ...keyring, commandKeys: { 'cmd-v2': keyring.commandKeys['cmd-v2'] } });
    expect(() => withoutOld.verifyCommand('admin-a', 'provider-create', command, signed)).toThrow();
  });

  it('rejects reuse of encryption material as a command authentication key', () => {
    expect(() => createProviderCrypto({ ...keyring, commandKeys: { 'cmd-v2': keyring.encryptionKeys['enc-v2'] } })).toThrow();
  });
});
