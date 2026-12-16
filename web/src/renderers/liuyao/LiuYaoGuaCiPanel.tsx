import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useState } from "react";
import { fetchFailed } from "../degradeCopy";
import { Gua64 } from "../../platform/liuyao/GuaConst.js";
import { guaScriptureKey, loadGuaScripture, type GuaScripture } from "../../platform/liuyao/guaScripture";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { LiuYaoAnalysis } from "./liuyaoTypes";

export { guaScriptureKey,  resetGuaScriptureCache } from "../../platform/liuyao/guaScripture";

/**
 * 六爻「卦辞」页：本卦 / 互卦 / 之卦的经传原文。
 *
 * 数据源＝随包的原版卦库 `public/data/auxiliary/gua/<六爻串>.json`（原版
 * `resources/gua/*.json` 逐字节副本，与「八卦类象」同一个真值源）。每卦含
 * 卦辞 / 逐爻爻辞 / 爻象（象曰）/ 彖 / 象；本组件只按字段原样呈现，
 * 文件缺失或取数失败时显式「经文未取数」，不生成任何替代经文。
 *
 * 键法：文件名＝六爻串，初爻在前，阳 1 阴 0（原版 `GuaHelper` 同口径）。
 */

export type GuaCiEntry = { label: string; key: string; guaName?: string };

function ScriptureBody({ entry, data }: { entry: GuaCiEntry; data: GuaScripture }) {
  const yaoCi = Array.isArray(data.爻辞) ? data.爻辞 : [];
  const yaoXiang = Array.isArray(data.爻象) ? data.爻象 : [];
  return (
    <article className="xy-liuyao-stack xy-liuyao-scripture">
      <header className="grid gap-1">
        <h4 className="xy-liuyao-scripture-title m-0">{data.desc || entry.guaName || data.name || "暂无数据"}</h4>
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-xy-text-muted">
          {data.ord ? <span>第 {data.ord} 卦</span> : null}
          {data.url ? (
            <a href={data.url} target="_blank" rel="noreferrer"
              className="inline-flex min-h-8 items-center text-xy-accent underline underline-offset-3 max-md:min-h-(--xy-touch)">
              原文对照
            </a>
          ) : null}
        </div>
      </header>

      <InspectorSection title="卦辞">
        {data.卦辞 ? <p className="xy-liuyao-scripture-lead">{data.卦辞}</p>
          : <p className="text-xy-danger">卦辞：该卦条目暂无数据</p>}
      </InspectorSection>

      <InspectorSection title="爻辞">
        {yaoCi.length ? (
          <ol className="m-0 list-none divide-y divide-xy-border p-0">
            {yaoCi.map((line, i) => (
              <li key={i} className="grid gap-1 py-2.5 first:pt-0 last:pb-0">
                <p className="font-medium text-xy-text">{line}</p>
                {yaoXiang[i] ? (
                  <p className="text-xy-text-secondary">象曰：{yaoXiang[i]}</p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : <p className="text-xy-danger">爻辞：该卦条目暂无数据</p>}
      </InspectorSection>

      {([["彖曰", data.彖], ["象曰", data.象]] as const).map(([title, content]) => content ? (
        <InspectorSection key={title} title={title}><p>{content}</p></InspectorSection>
      ) : null)}
    </article>
  );
}

export function LiuYaoGuaCiPanel({ entries }: { entries: GuaCiEntry[] }) {
  // 页签恒按原版「本 / 互 / 之」三页呈现（静卦时「之」与「本」同卦同文）。
  const tabs = entries;
  const [active, setActive] = useState(0);
  const [state, setState] = useState<Record<string, { data?: GuaScripture; error?: string }>>({});

  const keySig = entries.map((e) => e.key).join("|");
  // 六爻串去重后逐条取数；以串签名作依赖，避免每次渲染重复 fetch。
  const keys = useMemo(
    () => Array.from(new Set(keySig.split("|").filter((k) => /^[01]{6}$/.test(k)))),
    [keySig],
  );

  useEffect(() => {
    let alive = true;
    keys.forEach((key) => {
      loadGuaScripture(key)
        .then((data) => {
          if (alive) setState((prev) => ({ ...prev, [key]: { data } }));
        })
        .catch((e: unknown) => {
          if (alive) setState((prev) => ({ ...prev, [key]: { error: e instanceof Error ? e.message : String(e) } }));
        });
    });
    return () => {
      alive = false;
    };
  }, [keys]);

  const effective = Math.max(0, Math.min(active, tabs.length - 1));

  return (
    <div data-testid="liuyao-guaci">
      <Tabs className="flex-col" value={String(effective)} onValueChange={(value) => setActive(Number(value))}>
        <TabsList variant="sub-segmented" fill activateOnFocus className="max-w-full" aria-label="卦辞 本互之">
          {tabs.map((t, i) => (
            <TabsTrigger key={`${t.label}-${i}`} value={String(i)}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <p className="m-0 text-xs text-xy-text-muted">经传原文源自传统易经卦辞。</p>

        {tabs.map((current, i) => {
          const slot = current.key ? state[current.key] : undefined;
          return (
            <TabsContent keepMounted unstyled key={`${current.label}-${i}`} value={String(i)}>
              {i === effective && (!current.key ? (
                <p role="status" className="xy-liuyao-reading-status">
                  经文暂无数据：当前无有效卦象（请先在上方起卦）。
                </p>
              ) : slot?.error ? (
                <p role="status" className="xy-liuyao-reading-status">
                  经文{fetchFailed(slot.error)}
                </p>
              ) : !slot?.data ? (
                <p role="status" className="xy-liuyao-reading-status">
                  经文载入中…
                </p>
              ) : (
                <ScriptureBody entry={current} data={slot.data} />
              ))}
            </TabsContent>
          );
        })}
        {tabs.length === 0 ? <p role="status" className="xy-liuyao-reading-status">经文暂无数据：当前无有效卦象（请先在上方起卦）。</p> : null}
      </Tabs>
    </div>
  );
}

/**
 * 由原版引擎的装卦结果取「本 / 互 / 之」三卦的六爻串。
 * 本卦取起卦线值；互卦与之卦取引擎 `related` 的 Gua64 序号（与引擎同源），
 * 取不到就留空 → 该页签显式未取数（绝不自行拼一个卦出来）。
 */
export function guaCiEntries(input: {
  castLines?: number[] | null;
  result?: LiuYaoAnalysis | null;
  guaName?: string;
}): GuaCiEntry[] {
  const { castLines, result, guaName } = input;
  const guaOf = (index: unknown): number[] | null => {
    const i = Number(index);
    if (!Number.isFinite(i) || i < 0 || i >= 64) return null;
    const entry = (Gua64 as Array<{ value?: number[] }>)[i];
    return Array.isArray(entry?.value) ? entry.value : null;
  };
  const related = result?.related || {};
  return [
    { label: "本", key: guaScriptureKey(castLines), guaName: result?.gua?.name || guaName },
    { label: "互", key: guaScriptureKey(guaOf(related?.hu?.index)), guaName: related?.hu?.name },
    { label: "之", key: guaScriptureKey(guaOf(related?.bian?.index)), guaName: related?.bian?.name },
  ];
}
