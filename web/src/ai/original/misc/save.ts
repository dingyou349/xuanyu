/**
 * misc 族快照落库辅助（task-18）——薄包装，不改 techniqueSnapshots 语义。
 *
 * 契约（严禁造假）：
 *  - 只在面板/引擎拿到**真实结果**后调用；text 为空时不写（saveTechniqueSnapshot 自身空不覆盖）；
 *  - 子键按原版别名口径写：calendar 子 tab → calendar-huangli / calendar-tongshu / calendar-rizi
 *    （originalTechniqueRegistry.getTechniqueAliasList('calendar') 同源），同时保留 huangli/tongshu/rizi
 *    三个标签键；jieqi 分至 → jieqi_current / jieqi_chunfen / jieqi_xiazhi / jieqi_qiufen / jieqi_dongzhi。
 */
import { saveTechniqueSnapshot, type TechniqueSnapshotRecord } from "../../techniqueSnapshots";
import { CALENDAR_SUBTAB_SNAPSHOT_KEYS, JIEQI_CURRENT_SUBKEY, JIEQI_TITLE_TO_SUBKEY } from "./keys";

/** 单键落库（空文本 → null，不覆盖旧快照）。 */
export function saveMiscSnapshot(
  key: string,
  text: string | null | undefined,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord | null {
  return saveTechniqueSnapshot(key, text, meta);
}

/**
 * 黄历族三子 tab 落库：主键（huangli/tongshu/rizi）+ 原版 calendar 别名键（calendar-huangli/…）同文写入。
 * 同文在 AI 上下文按正文去重（collectAiSnapshots 已做），不会重复注入。
 */
export function saveCalendarTabSnapshot(
  tab: "huangli" | "tongshu" | "rizi",
  text: string | null | undefined,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord | null {
  const content = `${text ?? ""}`.trim();
  if (!content) return null;
  const primary = saveTechniqueSnapshot(tab, content, { ...(meta || {}), tab });
  const aliasIndex = tab === "huangli" ? 0 : tab === "tongshu" ? 1 : 2;
  saveTechniqueSnapshot(CALENDAR_SUBTAB_SNAPSHOT_KEYS[aliasIndex], content, { ...(meta || {}), tab, aliasFor: "calendar" });
  return primary;
}

/** 节气盘「当前页签」快照（jieqi_current）；分至标题另写 jieqi_<分至> 子键。 */
export function saveJieqiSnapshot(
  currentTab: string,
  text: string | null | undefined,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord[] {
  const content = `${text ?? ""}`.trim();
  if (!content) return [];
  const out: TechniqueSnapshotRecord[] = [];
  const current = saveTechniqueSnapshot(JIEQI_CURRENT_SUBKEY, content, { ...(meta || {}), tab: currentTab });
  if (current) out.push(current);
  const subKey = JIEQI_TITLE_TO_SUBKEY[currentTab];
  if (subKey) {
    const sub = saveTechniqueSnapshot(subKey, content, { ...(meta || {}), tab: currentTab, aliasFor: "jieqi" });
    if (sub) out.push(sub);
  }
  return out;
}

/** 节气盘整年快照（jieqi 主键）。 */
export function saveJieqiYearSnapshot(text: string | null | undefined, meta?: Record<string, unknown>): TechniqueSnapshotRecord | null {
  return saveTechniqueSnapshot("jieqi", text, meta);
}
