const DEVICE_KEY = 'horosa.ai.trial-device.v1';
const DEVICE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A persistent random browser marker; the server also limits the network. */
export function trialDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing && DEVICE_PATTERN.test(existing)) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const fresh = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem(DEVICE_KEY, fresh);
    const persisted = localStorage.getItem(DEVICE_KEY);
    if (!persisted || !DEVICE_PATTERN.test(persisted)) throw new Error('storage unavailable');
    return persisted;
  } catch {
    throw new Error('无法使用浏览器存储，请允许本机存储后再试用。');
  }
}
