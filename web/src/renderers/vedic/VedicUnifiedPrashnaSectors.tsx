import React from "react";
import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import {
  prashnaVal as val,
  type JudgeResult,
  type PrashnaSchool,
  type PrashnaSector,
  type SegmentResult,
  type TimingResult,
  type UnifiedPrashnaResult,
} from "./vedicUnifiedPrashnaHelpers";

export interface VedicUnifiedPrashnaSectorsProps {
  result: UnifiedPrashnaResult;
  schools: PrashnaSchool[];
  segment: PrashnaSector<SegmentResult>;
  judge: PrashnaSector<JudgeResult>;
  timing: PrashnaSector<TimingResult>;
}

export const VedicUnifiedPrashnaSectors: React.FC<VedicUnifiedPrashnaSectorsProps> = ({
  result,
  schools,
  segment,
  judge,
  timing,
}) => {
  const segmentRow = segment.data?.segment ?? null;
  const timingPath = timing.data?.path ?? null;
  const timingWindows = Array.isArray(timing.data?.timingWindows) ? timing.data.timingWindows : [];

  return (
    <article aria-label="Prashna 三流派结果">
      <p>问事时刻：{result.questionTime} · 主题：{result.matter}</p>
      {schools.includes("kp") && (
        <section aria-label="Prashna KP 结果">
          <h4>KP · 问数宫始与应期</h4>
          {result.kp?.available ? (
            <>
              <p>问数：{result.kp.number}；判事：{result.kp.judgement?.verdict || "未定"}</p>
              <p>候选应期：{result.kp.timingWindows?.length ?? 0} 项</p>
            </>
          ) : (
            <p>KP 不可用：{result.kp?.reason || "问数未满足条件"}</p>
          )}
        </section>
      )}
      {schools.includes("parashari") && (
        <section aria-label="Prashna Parashari 结果">
          <h4>Parāśarī · 问时天象</h4>
          <p>
            上升：{result.parashari?.lagna?.signLabel || result.parashari?.lagna?.sign}；月宿：
            {result.parashari?.moon?.nakshatra?.name}；月相日：
            {result.parashari?.moon?.tithi?.name}
          </p>
          <p>
            本命 Tara：{result.parashari?.taraBala?.label || "无本命月亮／不可用"}；
            Chandra：{result.parashari?.chandraBala?.house ?? "不可用"} 宫
          </p>
        </section>
      )}
      {schools.includes("tajika") && (
        <section aria-label="Prashna Tajika 结果">
          <h4>Tājika · 主星关系与 Saham</h4>
          <p>上升主星：{result.tajika?.lagnaLord}；事项主星：{result.tajika?.karyaLord}</p>
          <p>
            关系：{result.tajika?.ithasala?.type || result.tajika?.ithasala?.aspect || "未判定"}；
            Saham：{result.tajika?.saham?.key || "不可用"}
          </p>
        </section>
      )}

      <section aria-label="Prashna 分段取用">
        <h4>分段取用（249 分段）</h4>
        {segment.pending && <p>推算中…</p>}
        {segment.error && <ResultFeedback error={<>{segment.error}</>} />}
        {segment.data &&
          (segment.data.available === false ? (
            <ResultFeedback status={<>该问数超出 249 分段范围，暂无法匹配分段。</>} />
          ) : (
            <dl>
              <SharedKeyValueRow as="div" label={<>分段序号</>} value={<>{val(segmentRow?.index)}</>} />
              <SharedKeyValueRow as="div" label={<>星宿主（Star Lord）</>} value={<>{val(segmentRow?.starLord)}</>} />
              <SharedKeyValueRow as="div" label={<>子主星（Sub Lord）</>} value={<>{val(segmentRow?.subLord)}</>} />
              <SharedKeyValueRow
                as="div"
                label={<>月宿</>}
                value={<>{segmentRow?.nakName ? `${val(segmentRow.nakName)}（第 ${val(segmentRow?.nakIndex)} 宿）` : "暂无数据"}</>}
              />
              <SharedKeyValueRow as="div" label={<>星座号</>} value={<>{val(segmentRow?.signNo)}</>} />
              <SharedKeyValueRow
                as="div"
                label={<>黄经区间</>}
                value={
                  <>
                    {typeof segmentRow?.startLon === "number" && typeof segmentRow?.endLon === "number"
                      ? `${segmentRow.startLon.toFixed(6)}° – ${segmentRow.endLon.toFixed(6)}°`
                      : "暂无数据"}
                  </>
                }
              />
              <SharedKeyValueRow
                as="div"
                label={<>段宽</>}
                value={<>{typeof segmentRow?.widthDeg === "number" ? `${segmentRow.widthDeg.toFixed(6)}°` : "暂无数据"}</>}
              />
              <SharedKeyValueRow
                as="div"
                label={<>目标上升黄经</>}
                value={<>{typeof segment.data.targetLon === "number" ? `${segment.data.targetLon.toFixed(6)}°` : "暂无数据"}</>}
              />
            </dl>
          ))}
      </section>

      <section aria-label="Prashna 判词">
        <h4>问事判词</h4>
        {judge.pending && <p>推算中…</p>}
        {judge.error && <ResultFeedback error={<>{judge.error}</>} />}
        {judge.data &&
          (judge.data.available === false ? (
            <ResultFeedback
              status={
                <>
                  当前事项暂无对应宫组，无法给出判词
                  {judge.data.reason && judge.data.reason !== "unknown_matter" ? `（${judge.data.reason}）` : ""}。
                </>
              }
            />
          ) : (
            <>
              <p>
                事项：{val(judge.data.label || judge.data.matter)}；主判宫：{val(judge.data.primaryHouse)}；
                结论：{val(judge.data.verdict)}
              </p>
              <p>
                事项宫组：{Array.isArray(judge.data.houses) && judge.data.houses.length ? judge.data.houses.join(", ") : "暂无数据"}；
                命中：{Array.isArray(judge.data.hit) && judge.data.hit.length ? judge.data.hit.join(", ") : "未命中"}；
                阻碍命中：{Array.isArray(judge.data.negationHit) && judge.data.negationHit.length ? judge.data.negationHit.join(", ") : "无"}
              </p>
              {judge.data.chain?.length ? (
                <ol>{judge.data.chain.map((step, i) => <li key={i}>{step}</li>)}</ol>
              ) : (
                <p>判链：暂无数据</p>
              )}
              {judge.data.cslSigTiers ? (
                <p>
                  CSL 分层指示宫：
                  {(["A", "B", "C", "D"] as const)
                    .map((t) =>
                      `${t}=${Array.isArray(judge.data!.cslSigTiers![t]) ? judge.data!.cslSigTiers![t].join("/") || "—" : "暂无数据"}`,
                    )
                    .join("；")}
                </p>
              ) : null}
            </>
          ))}
      </section>

      <section aria-label="Prashna 应期">
        <h4>应期候选</h4>
        {timing.pending && <p>推算中…</p>}
        {timing.error && <ResultFeedback error={<>{timing.error}</>} />}
        {timing.data &&
          (timingPath?.available === false ? (
            <ResultFeedback status={<>缺少月亮位置或问事时刻，暂无法推算应期路径。</>} />
          ) : (
            <>
              <p>
                起运曜：{val(timingPath?.seedLord)}；运年长度：{val(timingPath?.yearLengthDays)} 天；
                层数：{Array.isArray(timingPath?.levels) ? timingPath.levels.length : "暂无数据"}
              </p>
              {timingWindows.length ? (
                <SharedTable density="compact" aria-label="Prashna 应期候选窗口">
                  <thead>
                    <tr><th>层</th><th>窗主</th><th>起</th><th>止</th><th>分数</th><th>依据</th></tr>
                  </thead>
                  <tbody>
                    {timingWindows.map((w, i) => (
                      <tr key={i}>
                        <td>{val(w.levelName ?? w.level)}</td>
                        <td>{val(w.lord)}</td>
                        <td>{val(w.start)}</td>
                        <td>{val(w.end)}</td>
                        <td>{typeof w.score === "number" ? w.score.toFixed(2) : "暂无数据"}</td>
                        <td>{Array.isArray(w.reasons) && w.reasons.length ? w.reasons.join("；") : "暂无数据"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              ) : (
                <p>当前未匹配到应期候选窗口。</p>
              )}
              <p className="text-[11px]">打分综合参考本盘当令星（Ruling Planets）、事项宫组、九曜宫位与问时月亮位置。</p>
            </>
          ))}
      </section>
    </article>
  );
};
