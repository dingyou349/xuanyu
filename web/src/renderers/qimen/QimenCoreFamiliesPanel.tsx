import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabScrollFades } from "@/components/ui/useTabScrollFades";
/**
 * 综合盘「家族」面板（task-27）：把核心 result 的 `allRaw`（金函玉鏡/刻家奇門/年家奇門/月家奇門…）
 * 逐家族如实渲染成 tabs。每个家族的数据形状不同（字符串 / 九宫映射 / 值符值使对象 / 数组），
 * 这里按**字段类型**通用渲染，不做任何技法推断：
 *   - 字符串/数字 → 标签：值
 *   - 九宫映射（键全部是宫名） → 九宫小表
 *   - 十二支映射 → 十二支小表
 *   - 数组 → 「、」连接
 *   - 嵌套对象 → 逐键展开
 * 缺字段一律显示「未取数」。
 */
import { useMemo, useRef, useState } from "react";
import type { QimenCoreFamily } from "../../platform/qimen/corePan";

const PALACE_ORDER = ["巽", "離", "坤", "震", "中", "兌", "艮", "坎", "乾"] as const;
const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

const isRec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const txt = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "暂无数据";
  if (Array.isArray(v)) return v.length ? v.map((x) => (x === null || x === undefined || x === "" ? "暂无数据" : String(x))).join("、") : "暂无数据";
  if (isRec(v)) return Object.entries(v).map(([k, vv]) => `${k}：${txt(vv)}`).join("；");
  return String(v);
};

/** 该对象是否是一个「宫名 → 值」的映射。 */
function asPalaceMap(v: unknown): Record<string, unknown> | null {
  if (!isRec(v)) return null;
  const keys = Object.keys(v);
  if (keys.length === 0) return null;
  return keys.every((k) => (PALACE_ORDER as readonly string[]).includes(k)) ? v : null;
}

function asZhiMap(v: unknown): Record<string, unknown> | null {
  if (!isRec(v)) return null;
  const keys = Object.keys(v);
  if (keys.length === 0) return null;
  return keys.every((k) => (ZHI_ORDER as readonly string[]).includes(k)) ? v : null;
}

function MapTable({ map, label, order }: { map: Record<string, unknown>; label: string; order: readonly string[] }) {
  return (
    <div aria-label={label} style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(64px,1fr))", gap: 6, fontSize: 13 }}>
      {order.map((k) => (
        <div key={k} style={{ border: "1px solid var(--xy-border-strong)", borderRadius: 6, padding: "4px 6px" }}>
          <strong>{k}</strong>
          <div>{map[k] === undefined || map[k] === "" ? "暂无数据" : txt(map[k])}</div>
        </div>
      ))}
    </div>
  );
}

function FamilyBody({ data }: { data: unknown }) {
  // 家族数据可能不是对象（例如年家奇門 直接是 "陰七局" 字符串）→ 原样显示，不当成空。
  if (!isRec(data)) {
    return <p aria-label="家族原始值">{txt(data)}</p>;
  }
  const entries = Object.entries(data);
  if (entries.length === 0) return <p>暂无数据：该流派核心暂未返回明细字段。</p>;
  const scalar: Array<[string, unknown]> = [];
  const maps: Array<[string, Record<string, unknown>, readonly string[]]> = [];
  for (const [key, value] of entries) {
    const palace = asPalaceMap(value);
    const zhi = asZhiMap(value);
    if (palace) maps.push([key, palace, PALACE_ORDER]);
    else if (zhi) maps.push([key, zhi, ZHI_ORDER]);
    else scalar.push([key, value]);
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {scalar.length > 0 && (
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 10px", fontSize: 13 }}>
          {scalar.map(([key, value]) => (
            <div key={key} style={{ display: "contents" }}>
              <dt style={{ opacity: 0.75 }}>{key}</dt>
              <dd style={{ margin: 0, wordBreak: "break-word" }}>{txt(value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {maps.map(([key, map, order]) => (
        <div key={key}>
          <h6 style={{ margin: "4px 0" }}>{key}</h6>
          <MapTable map={map} label={`${key}表`} order={order} />
        </div>
      ))}
    </div>
  );
}

export interface QimenCoreFamiliesPanelProps {
  families: QimenCoreFamily[];
  /** 主家族（時家），从其余家族里排除后作 tabs；主家族本身在盘面已显示 */
  primaryFamily?: string;
}

export function QimenCoreFamiliesPanel({ families, primaryFamily }: QimenCoreFamiliesPanelProps) {
  const list = useMemo(
    () => (Array.isArray(families) ? families.filter((f) => f && f.key && f.key !== primaryFamily) : []),
    [families, primaryFamily],
  );
  const [active, setActive] = useState<string>(() => list[0]?.key ?? "");
  const effective = list.some((f) => f.key === active) ? active : list[0]?.key ?? "";
  const listRef = useRef<HTMLDivElement>(null);
  const { fadeStart, fadeEnd } = useTabScrollFades({
    listRef,
    activeKey: effective,
    itemSignature: list.map((f) => f.key).join("|"),
  });
  if (list.length === 0) return null;
  const variant = list.length <= 5 ? "segmented" : "line";
  return (
    <section aria-label="综合家族盘" className="qimen-core-families" style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
      <h4 style={{ margin: 0 }}>综合家族（核心 allRaw 逐家族真实字段）</h4>
      <Tabs unstyled value={effective} onValueChange={(value) => { if (value) setActive(value); }} style={{ display: "grid", gap: 10 }}>
      <TabsList ref={listRef} unstyled fill variant={variant} shape="rounded" fadeStart={fadeStart} fadeEnd={fadeEnd} activateOnFocus aria-label="综合家族页签">
        {list.map((family) => (
          <TabsTrigger unstyled
            key={family.key}
            value={family.key}
            className={family.key === effective ? "is-active" : undefined}
          >
            {family.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {list.map((family) => (
        <TabsContent unstyled keepMounted key={family.key} value={family.key}>
          {family.key === effective && <article aria-label={`综合家族·${family.label}`} style={{ border: "1px solid var(--xy-border-strong)", borderRadius: 8, padding: "8px 10px" }}>
            <h5 style={{ margin: "0 0 6px" }}>{family.label}</h5>
            <FamilyBody data={family.data} />
          </article>}
        </TabsContent>
      ))}
      </Tabs>
    </section>
  );
}
