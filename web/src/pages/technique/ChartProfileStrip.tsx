import { useMemo } from "react";
import { ArrowLeft, SlidersHorizontal, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isSampleProfile, SAMPLE_PROFILE_TOOLTIP, type UserProfile } from "../../profile/profileManager";
import { computeProfileAstroPreview } from "../../profile/profileAstroPreview";

export interface ChartProfileStripProps {
  profile: UserProfile;
  activeChartLabel?: string;
  onReturnToChart?: () => void;
  onSwitchProfile?: () => void;
  onOpenCustomInput?: () => void;
}

export function ChartProfileStrip({
  profile,
  activeChartLabel,
  onReturnToChart,
  onSwitchProfile,
  onOpenCustomInput,
}: ChartProfileStripProps) {
  const preview = useMemo(() => {
    try {
      return computeProfileAstroPreview(profile);
    } catch {
      return null;
    }
  }, [profile.date, profile.time, profile.longitude, profile.zone, profile.isDst]);

  const initial = (profile.name || "命").trim().slice(0, 1) || "命";
  const isFemale = profile.gender === "female";
  const isSample = isSampleProfile(profile);

  return (
    <section className="xy-wx-profile-strip" aria-label="当前排盘基准档案">
      <div className="xy-wx-profile-identity">
        <span
          className={`xy-wx-profile-avatar${isFemale ? " is-female" : ""}`}
          aria-hidden="true"
        >
          {initial}
        </span>

        <div className="xy-wx-profile-copy">
          <div className="xy-wx-profile-title-row">
            <strong className="xy-wx-profile-name">{profile.name || "未命名档案"}</strong>
            {isSample && (
              onSwitchProfile ? (
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus"
                  title={SAMPLE_PROFILE_TOOLTIP}
                  aria-label={SAMPLE_PROFILE_TOOLTIP}
                  onClick={onSwitchProfile}
                >
                  <Badge variant="warning" size="xs">示例</Badge>
                </button>
              ) : (
                <Badge variant="warning" size="xs" title={SAMPLE_PROFILE_TOOLTIP}>
                  示例
                </Badge>
              )
            )}
            <span className={`xy-wx-profile-gender${isFemale ? " is-female" : ""}`}>
              {isFemale ? "坤造" : "乾造"}
            </span>
            {preview?.baziLine && (
              <span className="xy-wx-profile-bazi">{preview.baziLine}</span>
            )}
          </div>
          <div className="xy-wx-profile-meta xy-telemetry-num">
            <span>{profile.date} {(profile.time || "12:00").slice(0, 5)}</span>
            {profile.cityName && <span>· {profile.cityName}</span>}
            {preview?.zodiac && <span>· {preview.zodiac}</span>}
          </div>
        </div>
      </div>

      <div className="xy-wx-profile-actions">
        {activeChartLabel && onReturnToChart && (
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="xy-wx-profile-return"
            onClick={onReturnToChart}
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>返回当前盘面（{activeChartLabel}）</span>
          </Button>
        )}
        {onSwitchProfile && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="xy-wx-profile-action"
            onClick={onSwitchProfile}
          >
            <Users size={13} aria-hidden="true" />
            <span>切换档案</span>
          </Button>
        )}
        {onOpenCustomInput && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="xy-wx-profile-action"
            onClick={onOpenCustomInput}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>临时排盘 / 调参</span>
          </Button>
        )}
      </div>
    </section>
  );
}
