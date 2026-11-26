import type { ComponentType } from "react";
import { resultWorkspace } from "../../components/workbench/resultWorkspace";
import type { ZeriPanelProps } from "./zeriPanelBits";

type LoadPanel = () => Promise<ComponentType<ZeriPanelProps>>;
type LoadedPanel = ReturnType<typeof resultWorkspace<ZeriPanelProps>>;

interface ZeriWorkbenchTab {
  key: string;
  label: string;
  status: "ready" | "pending";
  Panel?: LoadedPanel;
  Workspace?: LoadedPanel;
  note?: string;
}

function workbench(key: string, label: string, panel: LoadPanel, workspace: LoadPanel): ZeriWorkbenchTab {
  return { key, label, status: "ready", Panel: resultWorkspace(panel), Workspace: resultWorkspace(workspace) };
}

// The keys match the reference ZeriMain tabs and persisted event charts.
export const ZERI_WORKBENCHES = [
  workbench("tianxing", "天星择日",
    () => import("./TianxingZeriPanel").then(module => module.TianxingZeriPanel),
    () => import("./TianxingZeriWorkspace").then(module => module.TianxingZeriWorkspace)),
  workbench("qimenzeri", "奇门择日",
    () => import("./QimenZeriPanel").then(module => module.QimenZeriPanel),
    () => import("./QimenZeriWorkspace").then(module => module.QimenZeriWorkspace)),
  workbench("huanglizeri", "黄历择日",
    () => import("./HuangliZeriPanel").then(module => module.HuangliZeriPanel),
    () => import("./HuangliZeriWorkspace").then(module => module.HuangliZeriWorkspace)),
  workbench("bazizeri", "八字择日",
    () => import("./BaziZeriPanel").then(module => module.BaziZeriPanel),
    () => import("./BaziZeriWorkspace").then(module => module.BaziZeriWorkspace)),
  workbench("taiyizeri", "太乙择日",
    () => import("./TaiyiZeriPanel").then(module => module.TaiyiZeriPanel),
    () => import("./TaiyiZeriWorkspace").then(module => module.TaiyiZeriWorkspace)),
  workbench("ziweizeri", "紫微择日",
    () => import("./ZiweiZeriPanel").then(module => module.ZiweiZeriPanel),
    () => import("./ZiweiZeriWorkspace").then(module => module.ZiweiZeriWorkspace)),
  workbench("liurengzeri", "六壬择日",
    () => import("./LiurengZeriPanel").then(module => module.LiurengZeriPanel),
    () => import("./LiurengZeriWorkspace").then(module => module.LiurengZeriWorkspace)),
  workbench("sanshizeri", "三式择日",
    () => import("./SanshiZeriPanel").then(module => module.SanshiZeriPanel),
    () => import("./SanshiZeriWorkspace").then(module => module.SanshiZeriWorkspace)),
  workbench("qizhengzeri", "七政择日",
    () => import("./QizhengZeriPanel").then(module => module.QizhengZeriPanel),
    () => import("./QizhengZeriWorkspace").then(module => module.QizhengZeriWorkspace)),
  workbench("indiazeri", "印度择日",
    () => import("./IndiaZeriPanel").then(module => module.IndiaZeriPanel),
    () => import("./IndiaZeriWorkspace").then(module => module.IndiaZeriWorkspace)),
];

export function zeriWorkbenchOf(key?: string): ZeriWorkbenchTab | null {
  return ZERI_WORKBENCHES.find(tab => tab.key === key) ?? null;
}
