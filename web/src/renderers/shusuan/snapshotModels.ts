/**
 * 数术族「各校真实模型」只读登记处（task-25）。
 *
 * 用途：正传五校（铁板/邵子/大定/六亲/心意）在本仓是彼此独立的面板，各自只持有本校的原生结果；
 * 而原版神数正传快照需要一份**汇总模型**（ZhengChuanMain.getModel）。此处在不触碰各校算法的前提下，
 * 让各校面板把自己**已算出的真实模型**登记进来，由 `ShuSuanBoard` 的只读汇总出口
 * （`buildShuSuanSnapshotModels`）取用。
 *
 * 契约：
 *  - 只存不产：登记对象必须是面板已拿到的真实结果经「形状包装」后的模型；
 *  - 面板卸载/结果失效即注销（不留旧模型冒充新盘）；
 *  - 读取方拿不到 → 视为「真实模型不齐」，调用方不得写键。
 */
import { useSyncExternalStore } from "react";

type Model = Record<string, unknown>;

const store = new Map<string, Model>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      /* noop */
    }
  });
}

/** 登记某校的真实（已包装）模型；传 null 表示注销。 */
export function registerShuSuanSchoolModel(school: string, model: Model | null | undefined): void {
  if (!school) return;
  if (!model) {
    if (store.delete(school)) emit();
    return;
  }
  store.set(school, model);
  emit();
}

/** 读取当前登记的全部模型（只读快照）。 */
export function readShuSuanSchoolModels(): Record<string, Model> {
  return Object.fromEntries(store.entries());
}

/** 清空（测试用）。 */
export function __resetShuSuanSchoolModels(): void {
  if (store.size === 0) return;
  store.clear();
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getVersion() {
  return version;
}

/** 订阅版本号：登记变化时触发重渲染（供 ShuSuanBoard 汇总出口使用）。 */
export function useShuSuanSchoolModelsVersion(): number {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}
