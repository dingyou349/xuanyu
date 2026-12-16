import { Clock, Compass, LayoutGrid, Palette } from "lucide-react";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioCommandDivider,
  StudioModeSwitch,
  StudioSegmentedControl,
  StudioToggleChip,
  TechniqueQuickFunctions,
} from "../../components/workbench";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";

export interface LiuRenStudioCommandBarProps {
  viewMode: StudioViewMode;
  onChangeViewMode: (next: StudioViewMode) => void;
  phone: boolean;
  style: "square" | "circle";
  onChangeStyle: (next: "square" | "circle") => void;
  showGroundBranch: boolean;
  onToggleGroundBranch: () => void;
  wuxingTint: boolean;
  onToggleWuxingTint: () => void;
  hasCourse: boolean;
  dirty: boolean;
  calculating: boolean;
  canRecalculate: boolean;
  onCast: () => void;
  onNowCast: () => void;
  onSave?: () => void;
  canPinSidebar: boolean;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  settingsDrawerOpen: boolean;
  onOpenDrawer: () => void;
}

export function LiuRenStudioCommandBar({
  viewMode,
  onChangeViewMode,
  phone,
  style,
  onChangeStyle,
  showGroundBranch,
  onToggleGroundBranch,
  wuxingTint,
  onToggleWuxingTint,
  hasCourse,
  dirty,
  calculating,
  canRecalculate,
  onCast,
  onNowCast,
  onSave,
  canPinSidebar,
  isPinnedLeft,
  onTogglePin,
  settingsDrawerOpen,
  onOpenDrawer,
}: LiuRenStudioCommandBarProps) {
  return (
    <StudioCommandBar
      ariaLabel="六壬控制栏"
      left={
        <>
          <StudioModeSwitch
            ariaLabel="六壬视角模式"
            value={viewMode}
            onChange={onChangeViewMode}
            compact={phone}
            plainLabel="简明断事"
            proLabel="专业研课"
            compactPlainLabel="简明"
            compactProLabel="专业"
          />

          {!phone && <StudioCommandDivider />}

          <StudioSegmentedControl<"square" | "circle">
            ariaLabel="六壬式盘形态"
            value={style}
            onValueChange={onChangeStyle}
            options={[
              {
                value: "square",
                label: "方盘",
                icon: <LayoutGrid size={12} aria-hidden="true" />,
              },
              {
                value: "circle",
                label: phone ? "圆盘" : "栻圆盘",
                icon: <Compass size={12} aria-hidden="true" />,
              },
            ]}
          />

          {((!phone && style === "square") || viewMode === "pro") && (
            <>
              {!phone && <StudioCommandDivider />}
              <div className="xy-studio-toggle-group">
                {!phone && style === "square" && (
                  <StudioToggleChip
                    pressed={showGroundBranch}
                    onToggle={onToggleGroundBranch}
                    label="地盘微标"
                    title="切换十二宫右下角地盘地支微标"
                  />
                )}

                {viewMode === "pro" && (
                  <StudioToggleChip
                    pressed={wuxingTint}
                    onToggle={onToggleWuxingTint}
                    icon={<Palette size={12} aria-hidden="true" />}
                    label="五行色"
                    title="按木火土金水为天盘与三传着色"
                  />
                )}
              </div>
            </>
          )}
        </>
      }
      quickFunctions={
        <TechniqueQuickFunctions
          variant="inline"
          kind={["liureng-gods", "liureng", "liuren"]}
          label="六壬"
          save
          hasResult={hasCourse && !dirty && !calculating}
          onSave={onSave}
          actions={[
            { label: "起课", onClick: onCast, disabled: calculating || !canRecalculate },
          ]}
        />
      }
      actions={
        canRecalculate ? (
          <StudioActionButton disabled={calculating} onClick={onNowCast}>
            <Clock size={13} aria-hidden="true" />
            <span>{phone ? "此刻" : "此刻起课"}</span>
          </StudioActionButton>
        ) : null
      }
      sidebarControl={{
        canPin: canPinSidebar,
        pinned: isPinnedLeft,
        onTogglePin,
        drawerOpen: settingsDrawerOpen,
        onOpenDrawer,
        settingsLabel: "参数",
        settingsAriaLabel: "六壬参数设置",
        pinLabel: "固定参数栏",
        unpinLabel: "收起参数栏",
      }}
    />
  );
}
