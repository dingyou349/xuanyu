// 原版 utils/safeStorage 的最小同构实现（与 src/platform/liuyao/safeStorage.js 同先例）：
// 存储失败绝不向上抛（原作在配额满/隐私模式下静默降级）。演禽 store 只用它持久化
// 流派/互锁设置，不参与算法输入；safeJson* 两函数逐字取自原版 utils/safeStorage.js。
export function safeLocalStorageGet(key) {
	try {
		if (typeof localStorage === 'undefined') return null;
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function safeLocalStorageSet(key, value) {
	try {
		if (typeof localStorage === 'undefined') return false;
		localStorage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
}

export function safeLocalStorageRemove(key) {
	try {
		if (typeof localStorage === 'undefined') return false;
		localStorage.removeItem(key);
		return true;
	} catch {
		return false;
	}
}

export function safeJsonParseFromStorage(key) {
	const raw = safeLocalStorageGet(key);
	if (!raw) { return null; }
	try {
		return JSON.parse(raw);
	} catch (e) {
		// JSON 损坏 → 自愈清除
		safeLocalStorageRemove(key);
		return null;
	}
}

export function safeJsonStringifyToStorage(key, obj) {
	try {
		return safeLocalStorageSet(key, JSON.stringify(obj));
	} catch (e) {
		// stringify 失败(循环引用等)→ 静默
		return false;
	}
}
