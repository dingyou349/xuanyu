import { useMemo } from "react";
import type { buildLiurenWorkbenchPan } from "../../platform/liureng/workbench";
import {
  analyzeSiKeRelations,
  plainLinkLabel,
  plainStageRole,
  shortJiangName,
  wuxingOf,
} from "./liurenPlainCopy";

type Course = ReturnType<typeof buildLiurenWorkbenchPan>;

export interface LiuRenCourseStageProps {
  course: Course;
  viewMode: "plain" | "pro";
  selectedBranch: string;
  wuxingTint: boolean;
  onSelectBranch: (branch: string) => void;
}

export function LiuRenCourseStage({
  course,
  viewMode,
  selectedBranch,
  wuxingTint,
  onSelectBranch,
}: LiuRenCourseStageProps) {
  const { ke, sanChuan, panels } = course;
  const sikeItems = useMemo(() => analyzeSiKeRelations(ke?.raw), [ke?.raw]);
  // 古法从右至左：四课、三课、二课、一课
  const sikeOrdered = useMemo(() => sikeItems.toReversed(), [sikeItems]);

  const wangShuaiList: Array<{ pos: string; zhi: string; wx: string; ws: string }> =
    panels?.shensha?.wangShuai || [];
  const relationFacts = panels?.sanChuanRelation?.facts || null;
  const relNodes: Array<{ pos: string; branch: string; wuxing: string; tags: string[] }> =
    relationFacts?.nodes || [];
  const relLinks: Array<{ from: string; to: string; rel: string }> =
    relationFacts?.links || [];

  const chuangList: string[] = Array.isArray(sanChuan?.cuang) ? sanChuan.cuang : [];
  const chuanJiangs: string[] = Array.isArray(sanChuan?.tianJiang) ? sanChuan.tianJiang : [];
  const chuanQins: string[] = Array.isArray(sanChuan?.liuQin) ? sanChuan.liuQin : [];

  return (
    <section className="liuren-course-stage" aria-label="四课与三传">
      {/* 三传 · 发用流转 */}
      <div className="liuren-course-block liuren-chuan-block">
        <div className="liuren-course-block-head">
          <span className="liuren-course-block-title">
            三传
            <span className="liuren-course-block-sub">
              {viewMode === "plain" ? "起因 → 过程 → 结果" : "发用 · 移易 · 归计"}
            </span>
          </span>
          {sanChuan?.name && <span className="liuren-seal-chip">{sanChuan.name}</span>}
        </div>

        <div className="liuren-chuan-track" aria-label="三传">
          {chuangList.map((ganZhi, idx) => {
            const isVoid = ganZhi.startsWith("空");
            const dunText = isVoid ? "空" : ganZhi.slice(0, -1);
            const branch = ganZhi.slice(-1);
            const jiang = chuanJiangs[idx] || "";
            const qin = chuanQins[idx] || "";
            const ws = wangShuaiList[idx]?.ws || "";
            const extraTags = (relNodes[idx]?.tags || []).filter((t) => !(t === "空" && isVoid));
            const role = plainStageRole(idx);
            const isSelected = Boolean(selectedBranch) && selectedBranch === branch;
            const wx = wuxingOf(branch);
            const linkAfter = idx < 2 ? relLinks[idx] : null;

            return (
              <div key={`${idx}-${branch}`} className="liuren-chuan-step">
                <button
                  type="button"
                  className={`liuren-chuan-card${idx === 0 ? " is-fayong" : ""}${isSelected ? " is-selected" : ""}`}
                  aria-pressed={isSelected}
                  aria-label={`${role.tag}，${ganZhi}，天将${jiang || "无"}，六亲${qin || "无"}${ws ? `，月令${ws}` : ""}`}
                  onClick={() => onSelectBranch(branch)}
                >
                  <div className="liuren-chuan-top">
                    <span className="liuren-chuan-pos">{idx === 0 ? "初传" : idx === 1 ? "中传" : "末传"}</span>
                    {idx === 0 && <span className="liuren-fayong-tag">发用</span>}
                    {ws && <span className={`liuren-ws-tag is-ws-${ws}`}>{ws}</span>}
                  </div>

                  <div className="liuren-chuan-main">
                    <span className="liuren-chuan-qin" title={qin}>{qin || "—"}</span>
                    <span className="liuren-chuan-gz">
                      {dunText ? (
                        <span className={`liuren-chuan-dun${isVoid ? " is-kong" : ""}`}>{dunText}</span>
                      ) : null}
                      <strong
                        className="liuren-chuan-zhi"
                        data-wx={wuxingTint && wx ? wx : undefined}
                      >
                        {branch}
                      </strong>
                    </span>
                    <span className="liuren-chuan-jiang" title={jiang}>
                      {jiang ? (viewMode === "plain" ? jiang : shortJiangName(jiang)) : "—"}
                    </span>
                  </div>

                  <div className="liuren-chuan-foot">
                    {viewMode === "plain" && <span className="liuren-chuan-plain-role">{role.plain}</span>}
                    {extraTags.length > 0 && (
                      <span className="liuren-chuan-badges">
                        {extraTags.map((tag) => (
                          <span key={tag} className="liuren-micro-badge">{tag}</span>
                        ))}
                      </span>
                    )}
                  </div>
                </button>

                {linkAfter && (
                  <div className="liuren-chuan-connector" aria-hidden="true">
                    <span className="liuren-chuan-arrow">→</span>
                    <span className={`liuren-chuan-rel is-rel-${linkAfter.rel}`}>
                      {viewMode === "plain" ? plainLinkLabel(linkAfter.rel) : linkAfter.rel}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 四课 · 正统从右至左 */}
      <div className="liuren-course-block liuren-sike-block">
        <div className="liuren-course-block-head">
          <span className="liuren-course-block-title">
            四课
            <span className="liuren-course-block-sub">
              {viewMode === "plain" ? "从右至左：我(干) ← 事(支)" : "从右至左 · 干阳/干阴/支阳/支阴"}
            </span>
          </span>
        </div>

        <div className="liuren-sike-grid" aria-label="四课">
          {sikeOrdered.map((item) => {
            const isSelected = Boolean(selectedBranch) && selectedBranch === item.up;
            const upWx = wuxingOf(item.up);
            return (
              <button
                key={item.index}
                type="button"
                className={`liuren-sike-col${isSelected ? " is-selected" : ""}${item.relationTone === "zei" ? " is-zei" : item.relationTone === "ke" ? " is-ke" : ""}`}
                aria-pressed={isSelected}
                aria-label={`${item.proLabel}，天将${item.jiang || "无"}，上神${item.up}，下神${item.down}${item.relationTag ? `，${item.relationTag}` : ""}`}
                onClick={() => item.up && onSelectBranch(item.up)}
              >
                <span className="liuren-sike-label">
                  {viewMode === "plain" ? item.plainLabel : item.proShort}
                </span>
                <span className="liuren-sike-jiang" title={item.jiang}>
                  {item.jiang || "—"}
                </span>
                <strong
                  className="liuren-sike-up"
                  data-wx={wuxingTint && upWx ? upWx : undefined}
                >
                  {item.up || "—"}
                </strong>
                <span className="liuren-sike-down">{item.down || "—"}</span>
                {item.relationTag ? (
                  <span className={`liuren-sike-rel is-tone-${item.relationTone}`}>
                    {item.relationArrow}
                    {item.relationTag}
                  </span>
                ) : (
                  <span className="liuren-sike-rel is-tone-none">—</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
