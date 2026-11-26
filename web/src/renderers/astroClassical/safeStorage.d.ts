export function safeLocalStorageGet(key: string): string | null;
export function safeLocalStorageSet(key: string, value: string): boolean;
export function safeLocalStorageRemove(key: string): void;
export function safeJsonParseFromStorage(key: string): unknown;
export function safeJsonStringifyToStorage(key: string, value: unknown): boolean;
export function clearRecoverableCaches(): number;
export function purgeQuotaEmergency(): number;
export function __resetCorruptUnarchivedForTests(): void;
