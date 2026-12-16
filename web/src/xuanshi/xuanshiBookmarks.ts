// 案头·私藏 —— 收藏系统(1:1 对齐星阙真实离线版收藏架构)。
// 各详情页(人物/事件/故事/术数/天象/朝代)右上角 ☆ 调 toggleBookmark;案头读 listBookmarks 展示、点开。
//
//  真值源 = window 级 in-memory 单例(非仅依赖 localStorage)。
//   在桌面壳/移动WebView环境中，in-memory list 为唯一真值源(本会话内 ☆↔案头 必定同步)，
//   localStorage 作尽力而为的跨重启持久化后端。挂 window 上确保跨模块/chunk 共享单例。

export interface BookmarkRecord {
  kind: string;
  ref: string | number;
  title: string;
  subtitle?: string;
  ts?: number;
}

const BM_KEY = 'horosa.xuanshi.bookmarks.v1';

interface BookmarkStore {
  list: BookmarkRecord[];
  subs: Set<() => void>;
}

declare global {
  interface Window {
    __xuanyuXuanshiBM?: BookmarkStore;
  }
}

let _ssrStore: BookmarkStore | null = null;

function safeParseStorage(key: string): BookmarkRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const v = localStorage.getItem(key);
    if (!v) return [];
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeStringifyStorage(key: string, val: unknown): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(val));
    }
  } catch {
    // ignore quota errors
  }
}

function store(): BookmarkStore {
  if (typeof window === 'undefined') {
    if (!_ssrStore) {
      _ssrStore = { list: [], subs: new Set() };
    }
    return _ssrStore;
  }
  if (!window.__xuanyuXuanshiBM) {
    const v = safeParseStorage(BM_KEY);
    window.__xuanyuXuanshiBM = { list: v, subs: new Set() };
  }
  return window.__xuanyuXuanshiBM;
}

function read(): BookmarkRecord[] {
  return store().list.slice();
}

function write(list: BookmarkRecord[]): void {
  const s = store();
  s.list = (list || []).slice(0, 300);
  safeStringifyStorage(BM_KEY, s.list);
  s.subs.forEach((fn) => {
    try {
      fn();
    } catch {
      /* noop */
    }
  });
}

export function listBookmarks(): BookmarkRecord[] {
  return read();
}

export function isBookmarked(kind: string, ref: string | number): boolean {
  return store().list.some((b) => b.kind === kind && String(b.ref) === String(ref));
}

export function removeBookmark(kind: string, ref: string | number): void {
  write(store().list.filter((b) => !(b.kind === kind && String(b.ref) === String(ref))));
}

export function toggleBookmark(item?: { kind: string; ref: string | number; title?: string; subtitle?: string } | null): boolean {
  if (!item || item.ref == null) return false;
  const list = read();
  const i = list.findIndex((b) => b.kind === item.kind && String(b.ref) === String(item.ref));
  if (i >= 0) {
    list.splice(i, 1);
    write(list);
    return false;
  }
  list.unshift({
    kind: item.kind,
    ref: item.ref,
    title: item.title || String(item.ref),
    subtitle: item.subtitle || '',
    ts: Date.now(),
  });
  write(list);
  return true;
}

export function subscribeBookmarks(fn: () => void): () => void {
  const s = store();
  s.subs.add(fn);
  return () => s.subs.delete(fn);
}
