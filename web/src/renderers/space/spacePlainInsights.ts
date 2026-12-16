import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import type { SpacePresetMode, SpaceWorkbenchSlots } from "../../SpaceChart";
import { formatSignDms } from "../shared/angleFormat";

function formatZodiacLon(lon: number): string {
  if (!Number.isFinite(lon)) return "暂无数据";
  return formatSignDms(lon, { shortSign: true, separator: "" });
}

const CENTER_ZH: Record<string, string> = {
  geo: "地心视角",
  地心: "地心视角",
  helio: "日心视角",
  日心: "日心视角",
  moon: "月心视角",
  月心: "月心视角",
  sun: "日心视角",
};

export interface SpacePlainActionHandlers {
  onPreset: (mode: SpacePresetMode) => void;
  onFocusBody: (id: string) => void;
}

export function buildSpacePlainModel(
  slots: SpaceWorkbenchSlots,
  handlers: SpacePlainActionHandlers,
): { model: StudioPlainInsightModel; summaryText: string; onFocusItem: (id: string) => void } {
  const centerDesc = CENTER_ZH[slots.centerLabel] || `${slots.centerLabel} 坐标系`;
  const bodyCount = slots.bodies.length;
  const aspectCount = slots.aspects.length;
  const sel = slots.selectedBody;
  const selName = sel ? sel.name || (sel.id ? slots.bodyName(sel.id) : "当前星体") : "";
  const selLon = sel && typeof sel.lon === "number" ? formatZodiacLon(sel.lon) : "";

  const headline = sel
    ? `当前聚焦：${selName}${selLon ? `（${selLon}）` : ""}`
    : `${bodyCount} 颗天体三维落位${aspectCount ? ` · ${aspectCount} 条相位` : ""}`;

  const sunBody = slots.bodies.find((b) => b.id === "Sun");
  const moonBody = slots.bodies.find((b) => b.id === "Moon");

  const highlights: StudioPlainHighlight[] = [
    ...(sel
      ? [
          {
            id: `space-sel-${sel.id}`,
            label: `已锁定星体：${selName}${selLon ? ` · 黄经 ${selLon}` : ""}`,
            badge: "3D 聚焦",
            tone: "accent" as const,
            detail: `黄纬 ${typeof sel.lat === "number" ? `${sel.lat.toFixed(2)}°` : "—"} · 距离 ${typeof sel.dist === "number" ? `${sel.dist.toFixed(3)} AU` : "—"}。点击可再次将相机飞向该星体。`,
            focusId: sel.id ? `body:${sel.id}` : undefined,
          },
        ]
      : []),
    {
      id: "space-preset-top",
      label: "切换「黄道北极俯视」：一眼看懂传统平面星盘如何从三维投影而来",
      badge: "一键视角",
      tone: "auspicious",
      detail: "从黄道北极正上方俯瞰，三维轨道立即化作熟悉的 360° 黄道十二宫圆盘。",
      focusId: "top",
    },
    {
      id: "space-preset-asc",
      label: "切换「地平东升平视」：直观感受星体升起与地平线高度",
      badge: "一键视角",
      tone: "shift",
      detail: "模拟观测者站在当地面向东方地平线，查看上升点（ASC）附近星体是已升起还是在地平之下。",
      focusId: "asc",
    },
    ...(sunBody
      ? [
          {
            id: "space-focus-sun",
            label: `飞向太阳：${formatZodiacLon(sunBody.lon)}（黄纬 ${sunBody.lat.toFixed(2)}°）`,
            badge: "点击定位",
            tone: "accent" as const,
            detail: "将 3D 相机平滑对焦到太阳，并在球面上高亮其黄经刻度与连线。",
            focusId: `body:${sunBody.id}`,
          },
        ]
      : []),
    ...(moonBody
      ? [
          {
            id: "space-focus-moon",
            label: `飞向月亮：${formatZodiacLon(moonBody.lon)}（黄纬 ${moonBody.lat.toFixed(2)}°）`,
            badge: "点击定位",
            tone: "neutral" as const,
            detail: "观察月亮相对黄道面的白道倾角（黄纬）与日月张角盈亏。",
            focusId: `body:${moonBody.id}`,
          },
        ]
      : []),
  ];

  const summaryText = [
    `【3D 星盘】${centerDesc} · 共 ${bodyCount} 颗星体 · ${aspectCount} 条相位`,
    sel ? `当前选中：${selName} ${selLon}` : "",
    ...slots.bodies.slice(0, 8).map((b) => `  · ${slots.bodyName(b.id)}：${formatZodiacLon(b.lon)}（黄纬 ${b.lat.toFixed(2)}°）`),
  ]
    .filter(Boolean)
    .join("\n");

  return {
    model: {
      eyebrow: "3D 星盘 · 简明解读",
      headline,
      lead: "将平面占星盘还原为真实三维天球与行星轨道：直观理解黄道、赤道、地平圈及星体高低俯仰的空间关系。",
      guideLine: "拖拽旋转天球、滚轮缩放，点击下方快捷视角卡片一键切换俯视/地平视角，专业研盘支持按坐标表点击飞向任意星体",
      metrics: [
        { label: "坐标系", value: centerDesc, tone: "accent" },
        { label: "实测星体", value: `${bodyCount} 颗`, tone: "auspicious" },
        { label: "空间相位", value: aspectCount ? `${aspectCount} 条` : "无", tone: "shift" },
        ...(slots.compassTelemetry
          ? [{ label: "视场仰角", value: `${slots.compassTelemetry.altitudeDeg.toFixed(0)}°` }]
          : []),
      ],
      highlights,
      primerTitle: "三维天球读盘导览",
      primerPoints: [
        "金色「黄道圈」为太阳周年视运动轨迹，对应平面星盘十二星座环；蓝色「天赤道」为地球赤道向宇宙延伸。",
        "「地平圈」区分天上与地下：地平之上为此时高悬天空之星体，地平之下则隐于地平线另一侧。",
        "切至专业研盘可在天体坐标表中检索任意星体，点击表行即驱动 3D 相机飞向并锁定目标。",
      ],
      aiPrompts: [
        {
          label: sel ? `解析 ${selName} 的三维空间落位` : "解析当前 3D 星盘整体天象分布",
          prompt: sel
            ? `请结合 3D 星盘中「${selName}」（${selLon}）的三维空间落位、地平高低与相位关系，清晰解析其天象象征。`
            : "请结合当前 3D 星盘的天体黄经、黄纬与空间相位分布，清晰概括最突出的天象特征。",
        },
      ],
      proSwitchText: "切至专业研盘，展开天体空间坐标联动表、全量相位与希腊点",
    },
    summaryText,
    onFocusItem(id) {
      if (id === "top" || id === "asc") handlers.onPreset(id);
      else if (id.startsWith("body:")) handlers.onFocusBody(id.slice("body:".length));
    },
  };
}
