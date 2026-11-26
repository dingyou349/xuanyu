import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { normalizeApiOrigin, UserClient } from './client';

export function createClient(): UserClient {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!configured) throw new Error('尚未配置业务服务地址。请在构建时设置 EXPO_PUBLIC_API_BASE_URL。');
  const origin = normalizeApiOrigin(configured);
  if (!__DEV__ && !origin.startsWith('https://')) throw new Error('正式版本的业务服务地址必须使用 HTTPS。');
  return new UserClient({
    baseUrl: origin,
    secure: {
      get: key => SecureStore.getItemAsync(key),
      set: (key, value) => SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
      remove: key => SecureStore.deleteItemAsync(key),
    },
    randomKey: () => Crypto.randomUUID(),
  });
}
