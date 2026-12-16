import type { ComponentType } from "react";
import { resultWorkspace } from "../../components/workbench/resultWorkspace";
import type { ZeriPanelProps } from "./zeriPanelBits";

type LoadPanel = () => Promise<ComponentType<ZeriPanelProps>>;
type LoadedPanel = ReturnType<typeof resultWorkspace<ZeriPanelProps>>;

interface ZeriWorkbenchTab {
  key: string;
  label: string;
  status: "ready" | "pending";
  /** True when `Workspace` already mounts its own StudioCommandBar / DualPersonaStudioFrame. */
  hasOwnStudioChrome: boolean;
  Panel?: LoadedPanel;
  Workspace?: LoadedPanel;
  note?: string;
}

function workbench(
  key: string,
  label: string,
  panel: LoadPanel,
  workspace: LoadPanel,
  hasOwnStudioChrome: boolean,
): ZeriWorkbenchTab {
  return {
    key,
    label,
    status: "ready",
    hasOwnStudioChrome,
    Panel: resultWorkspace(panel),
    Workspace: resultWorkspace(workspace),
  };
}

// The keys match the reference ZeriMain tabs and persisted event charts.
export const ZERI_WORKBENCHES = [
  workbench("tianxing", "天星择日",
    () => import("./TianxingZeriPanel").then(module => module.TianxingZeriPanel),
    () => import("./TianxingZeriWorkspace").then(module => module.TianxingZeriWorkspace),
    false),
  workbench("qimenzeri", "奇门择日",
    () => import("./QimenZeriPanel").then(module => module.QimenZeriPanel),
    () => import("./QimenZeriWorkspace").then(module => module.QimenZeriWorkspace),
    true),
  workbench("huanglizeri", "黄历择日",
    () => import("./HuangliZeriPanel").then(module => module.HuangliZeriPanel),
    () => import("./HuangliZeriWorkspace").then(module => module.HuangliZeriWorkspace),
    false),
  workbench("bazizeri", "八字择日",
    () => import("./BaziZeriPanel").then(module => module.BaziZeriPanel),
    () => import("./BaziZeriWorkspace").then(module => module.BaziZeriWorkspace),
    true),
  workbench("taiyizeri", "太乙择日",
    () => import("./TaiyiZeriPanel").then(module => module.TaiyiZeriPanel),
    () => import("./TaiyiZeriWorkspace").then(module => module.TaiyiZeriWorkspace),
    true),
  workbench("ziweizeri", "紫微择日",
    () => import("./ZiweiZeriPanel").then(module => module.ZiweiZeriPanel),
    () => import("./ZiweiZeriWorkspace").then(module => module.ZiweiZeriWorkspace),
    true),
  workbench("liurengzeri", "六壬择日",
    () => import("./LiuRenZeriPanel").then(module => module.LiuRenZeriPanel),
    () => import("./LiuRenZeriWorkspace").then(module => module.LiuRenZeriWorkspace),
    false),
  workbench("sanshizeri", "三式择日",
    () => import("./SanshiZeriPanel").then(module => module.SanshiZeriPanel),
    () => import("./SanshiZeriWorkspace").then(module => module.SanshiZeriWorkspace),
    true),
  workbench("qizhengzeri", "七政择日",
    () => import("./QizhengZeriPanel").then(module => module.QizhengZeriPanel),
    () => import("./QizhengZeriWorkspace").then(module => module.QizhengZeriWorkspace),
    true),
  workbench("indiazeri", "印度择日",
    () => import("./IndiaZeriPanel").then(module => module.IndiaZeriPanel),
    () => import("./IndiaZeriWorkspace").then(module => module.IndiaZeriWorkspace),
    true),
];

export function zeriWorkbenchOf(key?: string): ZeriWorkbenchTab | null {
  return ZERI_WORKBENCHES.find(tab => tab.key === key) ?? null;
}
