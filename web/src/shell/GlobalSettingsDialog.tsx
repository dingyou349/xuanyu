import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";
import { ChatGptSettingsModal } from "../settings/ChatGptSettingsModal";

export interface GlobalSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  activeDomains?: readonly TechniqueSettingsDomain[];
  activeTechniqueLabel?: string;
}

/**
 * 全局设置弹窗（统一接入 ChatGPT 风格全站设置中心，默认直达「排盘与历算」分类）。
 */
export function GlobalSettingsDialog({
  open,
  onClose,
  activeDomains,
  activeTechniqueLabel,
}: GlobalSettingsDialogProps) {
  return (
    <ChatGptSettingsModal
      open={open}
      initialTab="chart"
      title="全局设置"
      activeDomains={activeDomains}
      activeTechniqueLabel={activeTechniqueLabel}
      onClose={onClose}
    />
  );
}
