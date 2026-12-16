import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";

export type FengshuiWorkspaceMode = "canvas" | "schools";
export type FengshuiWorkspaceTab = "engine" | "three" | "remainder" | "geometry";

const WORKSPACE_INFO: Record<
  FengshuiWorkspaceMode,
  {
    name: string;
    headline: string;
    lead: string;
    guideLine: string;
    focusDetail: string;
    steps: string[];
  }
> = {
  canvas: {
    name: "户型纳气画布",
    headline: "上传户型图实测纳气、八卦阳宅或方位标注",
    lead: "上传户型图即可框选房屋、标定门向与正北，实测纳气评分、龙虎灶位与八卦六十四卦格局，也支持轻量方位标注并导出高清图。",
    guideLine: "有户型图选户型纳气画布上传标定；已知建筑坐向度数切二十派罗盘理气。",
    focusDetail: "未上传底图或未录实测角度前不预填假设值，所有星位与评分严格基于实测数据生成。",
    steps: [
      "阳宅快测：上传户型图 → 框选范围 → 标定入户门与正北，即得纳气评分与各房间诊断。",
      "八卦阳宅：切换八卦阳宅法后点选成员名分与厨卫客厅，自动推演六十四卦象意。",
      "方位标注：需要纯方位落点与导出底图时，可在画布顶栏切至方位标注模式。",
    ],
  },
  schools: {
    name: "二十派罗盘理气",
    headline: "综合罗经三针分层与二十门经典风水理气",
    lead: "涵盖综合罗经、八宅大游年、玄空飞星、三合水法、金锁玉关、乾坤国宝、紫白飞星、玄空六法、大玄空、水龙、化煞与阳宅判断等二十门流派。",
    guideLine: "先选目标流派并设定坐向、元运或命卦参数，左栏调参、中栏交互罗盘、右栏审读断语。",
    focusDetail: "罗盘支持拖拽旋针与点按读数，二十门理气、三派详盘与十六派参数专盘全部保留，方便多派互证。",
    steps: [
      "综合罗经：拖动或点按罗盘环面查看二十四山与度数，支持三元/三合/综合多盘式分层。",
      "核心理气：看命宅相配选八宅，看当运旺衰与流年飞星选玄空飞星或紫白，看室外砂水水口选金锁玉关或三合水法。",
      "多派互证：如需三派专盘对照或逐项细参推演，可在二十派罗盘理气顶栏切换对应视图。",
    ],
  },
};

export function buildLuopanPlainModel(input: {
  workspaceMode?: FengshuiWorkspaceMode;
  workspaceTab?: FengshuiWorkspaceTab;
  hasFloorPlan: boolean;
  markerCount: number;
  entryDoorAngle: string;
  unitDoorNorth: string;
  annotationActive?: boolean;
}): StudioPlainInsightModel {
  const mode: FengshuiWorkspaceMode = input.workspaceMode
    ?? (input.workspaceTab === "three" || input.workspaceTab === "remainder" ? "schools" : "canvas");
  const annotationActive = input.annotationActive ?? input.workspaceTab === "geometry";
  const info = WORKSPACE_INFO[mode];
  const highlights: StudioPlainHighlight[] = [
    {
      id: "fs-workspace-role",
      label: `当前模式：${info.name}`,
      badge: mode === "canvas" ? (annotationActive ? "方位标注" : "户型主画布") : "二十派理气",
      tone: annotationActive ? "caution" : "accent",
      detail: info.focusDetail,
    },
  ];

  if (mode === "canvas" && annotationActive) {
    const hasAngles = Boolean(input.entryDoorAngle.trim() || input.unitDoorNorth.trim());
    highlights.push({
      id: "fs-geometry-status",
      label: input.hasFloorPlan ? `已载入户型图 · 已标注 ${input.markerCount} 处` : "尚未上传户型图",
      badge: input.hasFloorPlan ? (hasAngles ? "已录实测角" : "待录角度") : "待上传",
      tone: input.hasFloorPlan ? "auspicious" : "shift",
      detail: input.hasFloorPlan
        ? "可继续点选画布添加功能区标记或导出标注图；如需完整纳气评分请返回纳气主画布。"
        : "未上传平面图与实测度数前不预填假设角度，请先上传真实户型图。",
    });
  } else {
    highlights.push({
      id: "fs-school-guide",
      label: "按场景选派速查",
      badge: "选派门径",
      tone: "shift",
      detail: "有户型图看居住气场 → 纳气盘法；看宅主命宅相配 → 八宅；看当运旺衰与流年煞位 → 玄空飞星 / 紫白；看室外砂水水口 → 金锁玉关 / 三合水法。",
    });
  }

  return {
    eyebrow: "风水罗盘 · 简明解读",
    headline: info.headline,
    lead: info.lead,
    guideLine: info.guideLine,
    metrics: [
      { label: "当前模式", value: info.name, tone: "accent" },
      { label: "收录流派", value: "20 门流派" },
      {
        label: "底图状态",
        value: annotationActive ? (input.hasFloorPlan ? `已载入 (${input.markerCount}点)` : "未上传") : "画布内管理",
      },
      { label: "测算口径", value: "实测为准" },
    ],
    highlights,
    primerTitle: "风水工作台识盘门径",
    primerPoints: info.steps,
    aiPrompts: [
      {
        label: "详析当前阳宅旺位与布局调理",
        prompt: "请结合当前风水工作台的实测盘面与评分结果，清晰指出核心旺位、潜在形煞或气煞，以及稳妥可行的布局改善建议。",
      },
      {
        label: "按我家户型推荐适用流派与测法",
        prompt: "我只有户型图和实测入户门/阳台朝向，应优先使用纳气盘法、八宅还是玄空飞星？请说明需要核准哪些关键方位数据。",
      },
    ],
    proSwitchText: "切至专业研盘，专注全幅罗盘画布与完整多派推演参数",
    actionHint: annotationActive
      ? { message: "前往户型纳气画布获取完整评分与龙虎判定", buttonLabel: "打开纳气主盘" }
      : undefined,
  };
}
