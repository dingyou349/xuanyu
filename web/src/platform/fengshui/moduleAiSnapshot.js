/* [vendored-fengshui · 移动端 shim] 原版 utils/moduleAiSnapshot 的模块快照存储（save/load）。
 * 原版把各技法的 AI 快照文本按模块键留存供 AI 导出读取；移动端由 web/src/ai/snapshotRegistry.ts
 * 承担同一角色 → 本 shim 在内存留文本（loadModuleAISnapshot 返回 { content, meta, savedAt }），
 * 并额外提供 subscribeModuleAISnapshot 订阅口供移动端面板把文本桥进快照注册表。
 * **移动端实现，不是原版逐字副本。**
 */
const store = new Map();
const listeners = new Set();
const emit = (key) => { listeners.forEach((cb)=>{ try { cb(key, store.get(key) || null); } catch (e) { /* noop */ } }); };

export function saveModuleAISnapshot(moduleKey, content, meta) {
	store.set(moduleKey, { content, meta: meta || null, savedAt: Date.now() });
	emit(moduleKey);
}
export function loadModuleAISnapshot(moduleKey) {
	return store.get(moduleKey) || null;
}
export function clearModuleAISnapshot(moduleKey) {
	store.delete(moduleKey);
	emit(moduleKey);
}
export function subscribeModuleAISnapshot(cb) {
	listeners.add(cb);
	return ()=>listeners.delete(cb);
}
