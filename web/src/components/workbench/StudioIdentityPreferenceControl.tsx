import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioSegmentedControl } from "@/components/ui/segmented-control";
import { useDefaultStudioViewMode, type StudioViewMode } from "../../hooks/useStudioPreferences";

const IDENTITY_OPTIONS: Array<{ value: StudioViewMode; label: string }> = [
  { value: "plain", label: "简明解读（新手友好）" },
  { value: "pro", label: "专业研盘（全量明细）" },
];

const COMPACT_IDENTITY_OPTIONS: Array<{ value: StudioViewMode; label: string }> = [
  { value: "plain", label: "简明解读" },
  { value: "pro", label: "专业研盘" },
];

export interface StudioIdentityPreferenceControlProps {
  compact?: boolean;
  showHeading?: boolean;
}

/**
 * Shared site-wide default studio identity control:
 * un-overridden studios inherit this preference immediately; per-module switches
 * remain independent until reset.
 */
export function StudioIdentityPreferenceControl({
  compact = false,
  showHeading = true,
}: StudioIdentityPreferenceControlProps) {
  const { defaultViewMode, setDefaultViewMode, overrideCount, resetOverrides } = useDefaultStudioViewMode();

  return (
    <section
      className="grid gap-2"
      aria-label="默认读盘模式偏好"
      data-testid="studio-identity-preference"
    >
      {showHeading ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="xy-field-label m-0">默认读盘模式</h3>
          {overrideCount > 0 ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={resetOverrides}
              title="清除各板块单独记忆，让全部板块立即跟随上方全站默认模式"
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>恢复 {overrideCount} 项单独设置</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      <RadioSegmentedControl<StudioViewMode>
        label="全站默认读盘模式"
        value={defaultViewMode}
        options={compact ? COMPACT_IDENTITY_OPTIONS : IDENTITY_OPTIONS}
        onChange={setDefaultViewMode}
      />

      <p className="m-0 text-xs leading-relaxed text-xy-text-muted">
        未单独切换过的板块自动继承此设置；在具体盘面内随时可切「简明 / 专业」并独立记住。
        {!showHeading && overrideCount > 0 ? (
          <>
            {" "}
            <Button
              type="button"
              size="xs"
              variant="link"
              onClick={resetOverrides}
            >
              恢复 {overrideCount} 项独立板块跟随默认
            </Button>
          </>
        ) : null}
      </p>
    </section>
  );
}
