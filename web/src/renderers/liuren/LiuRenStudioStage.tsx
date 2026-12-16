import { Button as ShadcnButton } from "@/components/ui/button";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { ResultStates } from "../result-shell/ResultStates";
import { LiuRenBoardStage } from "./LiuRenBoardStage";
import { LiuRenCourseStage } from "./LiuRenCourseStage";
import type { LiurenCourse } from "./liurenTypes";
import type { LiuRenCourseContext } from "./useLiuRenCourseState";

export interface LiuRenStudioStageProps {
  current: LiuRenCourseContext | null;
  frozenInvalid: boolean;
  resultError?: string;
  course?: LiurenCourse;
  timeAlg: number;
  displayTime: string;
  style: "square" | "circle";
  viewMode: StudioViewMode;
  selectedBranch: string;
  wuxingTint: boolean;
  showGroundBranch: boolean;
  onSelectBranch: (branch: string) => void;
  onRetry: () => void;
}

export function LiuRenStudioStage({
  current,
  frozenInvalid,
  resultError,
  course,
  timeAlg,
  displayTime,
  style,
  viewMode,
  selectedBranch,
  wuxingTint,
  showGroundBranch,
  onSelectBranch,
  onRetry,
}: LiuRenStudioStageProps) {
  if (current?.status === "loading" || !current) {
    return (
      <div className="liuren-state-box">
        <ResultStates loading loadingText="正在取得同课四柱与星历…" />
      </div>
    );
  }
  if (current.status === "error") {
    return (
      <div className="liuren-state-box is-error">
        <ResultStates error={current.error} alertClassName="liuren-error-banner" />
        <ShadcnButton onClick={onRetry} variant="outline" size="sm" type="button">
          {frozenInvalid ? "按当前参数重新起课" : "重试"}
        </ShadcnButton>
      </div>
    );
  }
  if (resultError) {
    return (
      <div className="liuren-state-box is-error">
        <ResultStates error={resultError} alertClassName="liuren-error-banner" />
      </div>
    );
  }
  if (!course) return null;

  return (
    <>
      {/* 课头铭牌 */}
      <div className="liuren-masthead">
        <div className="liuren-masthead-pillars">
          <span className="liuren-pillar-badge">
            {course.meta.yearGanZi}年 {course.meta.monthGanZi}月{" "}
            <strong>{course.meta.dayGanZi}日</strong> {course.meta.timeGanZi}时
          </span>
          <span className="liuren-masthead-time xy-telemetry-num">
            {timeAlg === 0 ? "真太阳时" : "直接时间"}：{displayTime}
          </span>
        </div>
        <div className="liuren-masthead-meta">
          <span>课式：{course.sanChuan.name}</span>
          <span aria-hidden="true">·</span>
          <span>月将：{course.meta.yue}</span>
          <span aria-hidden="true">·</span>
          <span>{course.meta.isDiurnal ? "昼占" : "夜占"}</span>
          {course.layout?.guizi && (
            <>
              <span aria-hidden="true">·</span>
              <span>贵人：{course.layout.guizi}</span>
            </>
          )}
        </div>
      </div>

      {/* 传课独立台：四课（右起） + 三传（方圆盘均常驻同屏） */}
      <LiuRenCourseStage
        course={course}
        viewMode={viewMode}
        selectedBranch={selectedBranch}
        wuxingTint={wuxingTint}
        onSelectBranch={onSelectBranch}
      />

      {/* 十二宫经典方盘 / 古栻三环圆盘 */}
      <LiuRenBoardStage
        course={course}
        style={style}
        viewMode={viewMode}
        selectedBranch={selectedBranch}
        wuxingTint={wuxingTint}
        showGroundBranch={showGroundBranch}
        onSelectBranch={onSelectBranch}
      />
    </>
  );
}
