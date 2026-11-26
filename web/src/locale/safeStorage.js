// Display preferences never evict chart records or other user data when storage is full.
export function safeLocalStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return window.localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}
