import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadProviderCrypto } from '../src/ai/providerKeyring.js';

describe('provider keyring loading', () => {
  it('loads versioned independent key material from an explicit file and never generates missing keys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'horosa-provider-fixture-'));
    const path = join(dir, 'keyring.json');
    try {
      expect(loadProviderCrypto({})).toBeUndefined();
      expect(() => loadProviderCrypto({ HOROSA_AI_PROVIDER_KEYRING_FILE: path })).toThrow();
      writeFileSync(path, JSON.stringify({ version: 1, currentEncryptionKeyId: 'enc1', encryptionKeys: { enc1: Buffer.alloc(32, 1).toString('base64url') },
        currentCommandKeyId: 'cmd1', commandKeys: { cmd1: Buffer.alloc(32, 2).toString('base64url') } }), { mode: 0o600 });
      const crypto = loadProviderCrypto({ HOROSA_AI_PROVIDER_KEYRING_FILE: path });
      expect(crypto).toBeDefined();
      const identity = { providerId: 'provider', connectionId: 'connection', baseUrl: 'https://example.com/v1' };
      expect(crypto!.open(identity, crypto!.seal(identity, 'synthetic-key'))).toBe('synthetic-key');
      writeFileSync(path, JSON.stringify({ version: 1, currentEncryptionKeyId: 'enc1', encryptionKeys: { enc1: 'invalid' },
        currentCommandKeyId: 'cmd1', commandKeys: { cmd1: Buffer.alloc(32, 2).toString('base64url') } }));
      expect(() => loadProviderCrypto({ HOROSA_AI_PROVIDER_KEYRING_FILE: path })).toThrow();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
