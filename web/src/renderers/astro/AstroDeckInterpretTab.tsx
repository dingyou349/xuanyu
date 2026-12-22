import { navigateAppPath } from "../../routes/router";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { AI_SNAPSHOT_EVENT, collectAiSnapshots, type AiSnapshot } from "../../ai/snapshotRegistry";
import { asRecord } from "./astroTypes";
import type { Chart } from "../../types";

const NON_ASTRO_PREFIX =
  /^(bazi|ziwei|qizheng|liuyao|meihua|qimen|calendar|tarot|fengshui|daliuren|taiyi|jinkoujue|huangli|rizi)/i;

function readFilteredSnapshots(chartData: unknown): AiSnapshot[] {
  const chartRec = asRecord(chartData);
  try {
    return collectAiSnapshots(chartData as Chart).filter(
      (snap) => (chartRec.kind && chartRec.kind !== "astrology") || !NON_ASTRO_PREFIX.test(snap.id),
    );
  } catch {
    return [];
  }
}

/**
 * 「解读」页签（盘内 AI 解读素材）。
 * 仅呈现已注册的真实技法快照；无素材时显式提示并提供跳转 AI 解读页的入口。
 */
export function DeckInterpretTab({ chartData }: { chartData: unknown }) {
  const [snapshots, setSnapshots] = useState<AiSnapshot[]>(() => readFilteredSnapshots(chartData));
  useEffect(() => {
    const refresh = () => setSnapshots(readFilteredSnapshots(chartData));
    if (typeof window !== "undefined") window.addEventListener(AI_SNAPSHOT_EVENT, refresh);
    refresh();
    return () => {
      if (typeof window !== "undefined") window.removeEventListener(AI_SNAPSHOT_EVENT, refresh);
    };
  }, [chartData]);

  const clip = (text: string, max = 1600) => (text.length > max ? `${text.slice(0, max)}…（截断）` : text);
  const goAi = () => {
    navigateAppPath("/ai");
  };

  if (!snapshots.length) {
    return (
      <Card
        as="section"
        variant="default"
        frame="song"
        size="sm"
        aria-label="盘内解读（尚未生成）"
        className="gap-2 px-3"
      >
        <p role="status" className="m-0 text-sm font-semibold text-xy-text">
          尚未生成解读：当前命盘还没有可展示的解读素材。
        </p>
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
          AI 解读在「AI 分析」页按会话生成与保存；此处只呈现当前命盘的解读素材，无素材时留空。
        </p>
        <div>
          <ShadcnButton size="sm" variant="outline" type="button" onClick={goAi}>
            去 AI 解读页
          </ShadcnButton>
        </div>
      </Card>
    );
  }

  return (
    <section aria-label="盘内解读素材" className="grid min-w-0 gap-3">
      <p className="m-0 text-xs text-xy-text-secondary xy-telemetry-num">
        以下 {snapshots.length} 段为当前命盘的解读素材：
      </p>
      {snapshots.map((snapshot) => (
        <Card
          as="article"
          key={snapshot.id}
          variant="default"
          frame="song"
          size="sm"
          aria-label={`解读素材 ${snapshot.title}`}
          className="min-w-0 gap-0 rounded-lg border-xy-border py-0"
        >
          <h4 className="m-0 border-b border-xy-border bg-xy-surface-sunken/40 px-3 py-2 text-sm font-semibold text-xy-text [overflow-wrap:anywhere]">
            {snapshot.title}
          </h4>
          <CardContent className="py-3">
            <pre className="astro-deck-interpret-text m-0 whitespace-pre-wrap text-xs leading-relaxed text-xy-text [overflow-wrap:anywhere]">
              {clip(snapshot.text)}
            </pre>
          </CardContent>
        </Card>
      ))}
      <div>
        <ShadcnButton size="sm" variant="outline" type="button" onClick={goAi}>
          去 AI 解读页
        </ShadcnButton>
      </div>
    </section>
  );
}
