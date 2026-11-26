// 原版 utils/safeStorage 的最小同构实现：存储失败绝不向上抛（原作在配额满/隐私模式下
// 静默降级）。六爻引擎只用它保存/读取默认设置，不参与算法输入。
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
