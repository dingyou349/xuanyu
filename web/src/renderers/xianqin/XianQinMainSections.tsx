import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";

export type XianQinMainRequest = { date: string; time: string; zone: string; gender: "male" | "female" };
type Row = { label: string; value: string };
type Section = { title: string; rows: Row[] };
type MainResult = { sections: Section[]; snapshot?: string };
type MainRpcResponse = { ResultCode?: number; Result?: MainResult };
type State = { key: string; status: "loading" | "ready" | "error"; result?: MainResult; error?: string };

const TITLES = {
  stars: ["三星", "三星·元辰", "衍生星", "二十八宿禽"],
  yunxian: ["大限", "流年小限", "神煞·待校"],
} as const;

/** 主命盘与演法事盘独立；只渲染当前出生资料对应的真实结果。 */
export function XianQinMainSections({ request, restored, tab }: {
  request: XianQinMainRequest | null;
  restored: boolean;
  tab: keyof typeof TITLES;
}) {
  const requestKey = request ? JSON.stringify(request) : "";
  const [state, setState] = useState<State | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!requestKey || restored) return;
    let active = true;
    setState({ key: requestKey, status: "loading" });
    invokeUniversalBackendRpc<MainRpcResponse>("mingother/xianqin/main", JSON.parse(requestKey))
      .then((response) => {
        if (!active) return;
        const result = response?.Result;
        if (response?.ResultCode !== 0 || !Array.isArray(result?.sections)) {
          throw new Error("主命盘返回的数据不完整");
        }
        setState({ key: requestKey, status: "ready", result });
      })
      .catch((reason) => {
        if (!active) return;
        setState({ key: requestKey, status: "error", error: reason instanceof Error ? reason.message : String(reason) });
      });
    return () => { active = false; };
  }, [requestKey, restored, attempt]);

  const current = !restored && state?.key === requestKey ? state : null;
  const snapshot = current?.status === "ready" && typeof current.result?.snapshot === "string"
    ? current.result.snapshot.trim() : "";
  useEffect(() => {
    if (!snapshot) return;
    return registerAiSnapshot("xianqin.main", () => ({ id: "xianqin.main", title: "万化仙禽主命盘", text: snapshot }));
  }, [snapshot]);

  if (restored) return <p role="status">事盘未保存主命盘，请返回当前盘查看星禽和运限。</p>;
  if (!requestKey) return <p role="status">暂无数据：主命盘需要日期、时间、时区和性别。</p>;
  if (!current || current.status === "loading") return <p role="status">正在计算主命盘…</p>;
  if (current.status === "error") return <div role="alert">
    <p>主命盘计算失败：{current.error}</p>
    <ShadcnButton unstyled type="button" onClick={() => setAttempt((value) => value + 1)}>重试主命盘</ShadcnButton>
  </div>;

  const titles: readonly string[] = TITLES[tab];
  const sections = current.result!.sections.filter((section) => titles.includes(section?.title) && Array.isArray(section.rows));
  if (!sections.length) return <p role="status">主命盘未返回此页的数据。</p>;
  return <div>{sections.map((section) => <section key={section.title} style={{ border: "1px solid var(--xy-border, rgba(120,120,120,0.28))", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>
    <h3 style={{ margin: "0 0 6px", fontSize: 13 }}>{section.title}</h3>
    <dl style={{ margin: 0 }}>{section.rows.map((row, index) => <div key={`${row.label}-${index}`} style={{ display: "flex", gap: 8, fontSize: 12.5, lineHeight: 1.8 }}>
      <dt style={{ flex: "0 0 7em", color: "var(--xy-text-muted)" }}>{row.label}</dt>
      <dd style={{ margin: 0, overflowWrap: "anywhere" }}>{row.value}</dd>
    </div>)}</dl>
  </section>)}</div>;
}
