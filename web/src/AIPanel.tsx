import { navigateAppPath } from "./routes/router";
import { Activity } from "react";
import type { CaseLaunch } from "./ai/caseConversation";
import { AgentHubWorkspace } from "./ai/hub/AgentHubWorkspace";
import type { Chart, ResultProvenance, Session } from "./types";

export interface AIPanelProps {
  session?: Session | null;
  currentChart?: Chart | null;
  currentProvenance?: ResultProvenance;
  caseLaunch?: CaseLaunch;
  onLogin?: () => void;
  visible?: boolean;
  sourceLaunchId?: number;
  /** When provided, this workspace uses the current direction calculation only. */
  requiredSourceSignature?: string;
  /** 手机全屏问策退路返回回调。 */
  onExit?: () => void;
  /** 从「随身问策」半屏升格带入的已保存会话 ID 与输入框草稿。 */
  quickHandoff?: { id: string; chatId?: string | null; draft?: string } | null;
  /** 当前是否墨夜（深色）外观。 */
  dark?: boolean;
  /** 嵌入双核舞台左侧工作舱。 */
  embedded?: boolean;
  /** 可选：从问策开场或快捷芯片直接向相邻舞台投射/打开指定技法排盘。 */
  onLaunchTechnique?: (kind: string, menu?: string, subtab?: string) => void;
}

export function AIPanel({
  session,
  currentChart,
  currentProvenance,
  onLogin,
  visible = true,
  sourceLaunchId,
  requiredSourceSignature,
  onExit,
  quickHandoff = null,
  embedded = false,
  onLaunchTechnique,
}: AIPanelProps) {
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      <AgentHubWorkspace
        key={session?.user.id ?? "anonymous"}
        session={session}
        currentChart={currentChart}
        currentProvenance={currentProvenance}
        visible={visible}
        sourceLaunchId={sourceLaunchId}
        requiredSourceSignature={requiredSourceSignature}
        embedded={embedded}
        quickHandoff={quickHandoff}
        onLogin={onLogin}
        onExit={onExit}
        onOpenFullScreen={() => {
          navigateAppPath("/ai");
        }}
        onLaunchTechnique={onLaunchTechnique}
      />
    </Activity>
  );
}
