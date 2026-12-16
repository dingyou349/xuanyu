export type RealmId = "fate" | "shusuan" | "oracle" | "cosmos";

/**
 * 领域/子簇的**展示层**分组。
 *
 * 契约（E5 收敛，见 docs/parity/2026-10-23-e5-subtabs-help-ia.md）：
 *   - kinds 只用于「按簇列出技法」的视图与计数，不产生任何导航动作；
 *   - 导航与排盘的唯一入口是 design/techniqueMenu.ts 的 27 条菜单（经
 *     design/workbench.ts 解析成 kind），移动端 kind 直选页最终也调用同一个
 *     App.tsx 的 autoStartTechnique，不存在第二套跳转；
 *   - 因此本表不需要与 TECHNIQUE_METADATA 逐字同步（当前 3 条 auxiliary-* 只在
 *     metadata 侧登记，属已知的视图漂移，测试按白名单锁定）。
 */
export interface SubCluster {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** 视图分组用的 kind 列表；不是入口清单，点击仍走 27 条菜单解析。 */
  kinds: string[];
}

export interface RealmDefinition {
  id: RealmId;
  name: string;
  shortName: string;
  english: string;
  badge: string;
  clusters: SubCluster[];
}

export interface TechniqueMetadataEntry {
  name: string;
  subTitle: string;
  tag: string;
  icon: string;
  realm: RealmId;
  clusterId: string;
  keywords: string;
}
