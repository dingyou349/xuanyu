import { ChevronDown, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const ASK_MODES = {
  chat: "普通对话",
  analysis: "命盘与资料",
  reference: "择日与参考",
  archives: "档案与任务",
} as const;

export type AskMode = keyof typeof ASK_MODES;

export function AiAgentModeMenu({ mode, available, disabled, onChange }: {
  mode: AskMode;
  available: boolean;
  disabled: boolean;
  onChange: (mode: AskMode) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="问策模式"
        title={available ? ASK_MODES[mode] : "工具问策需要支持工具调用的模型"}
        render={<Button size="sm" variant={mode === "chat" ? "ghost" : "outline"} disabled={disabled} />}
        className="ai-composer-tool-mode"
      >
        <ScanSearch aria-hidden="true" />
        {ASK_MODES[mode]}
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label="问策模式">
        <DropdownMenuRadioGroup value={mode} onValueChange={value => onChange(value as AskMode)}>
          {Object.entries(ASK_MODES).map(([key, label]) => <DropdownMenuRadioItem
            key={key} value={key} closeOnClick disabled={key !== "chat" && !available}
          >{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        {!available && <p className="ai-composer-tool-mode-help">请先选用支持工具调用的自定义模型或登录后使用服务端模型。</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
