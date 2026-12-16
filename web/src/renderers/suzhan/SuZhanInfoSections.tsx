import { useState, type ReactNode } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { InspectorTabStrip } from "../../components/workbench/InspectorTabStrip";
import { notFetched } from "../degradeCopy";
import {
  ZI_BRANCHES,
  type EmbeddedProTab,
  type SuZhanGuolaoGods,
  type SuZhanMansionFact,
  type SuZhanWorkbenchModel,
} from "./suZhanTypes";

export function SuZhanOverviewCard({ infoRows }: { infoRows: Array<[string, string]> }): ReactNode {
  return (
    <div className="suzhan-info-card">
      {infoRows.map(([label, value]) => (
        <div className="suzhan-info-row" key={label}>
          <span>{label}</span>
          <strong data-testid={`suzhan-info-${label}`}>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export function SuZhanMansionTable({
  ready,
  mansionFacts,
}: {
  ready: boolean;
  mansionFacts: SuZhanMansionFact[];
}): ReactNode {
  return (
    <>
      <h4>二十八宿分布</h4>
      {ready ? (
        <SharedTable
          density="compact"
          containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}
          className="suzhan-mansion-table"
        >
          <thead>
            <tr>
              <th>宿</th>
              <th>距星</th>
              <th>宿界宽</th>
              <th>星曜（入宿度）</th>
            </tr>
          </thead>
          <tbody>
            {mansionFacts.map((row) => (
              <tr key={row.name} data-suzhan-mansion={row.name}>
                <td>{row.name}</td>
                <td className="xy-telemetry-num">{row.ra === null ? "暂无数据" : row.ra.toFixed(2)}</td>
                <td className="xy-telemetry-num">{row.width === null ? "暂无数据" : `${row.width.toFixed(2)}°`}</td>
                <td>{row.planetLines.length ? row.planetLines.join("、") : "星曜：无"}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      ) : (
        <p className="suzhan-empty">二十八宿分布：暂无数据</p>
      )}
    </>
  );
}

export function SuZhanHouseLines({ houseSuLines }: { houseSuLines: string[] }): ReactNode {
  return (
    <>
      <h4>宫宿</h4>
      {houseSuLines.length ? (
        <div className="suzhan-line-list" data-testid="suzhan-house-su-lines">
          {houseSuLines.filter(Boolean).map((line, index) => (
            <div
              key={`${index}_${line}`}
              className={line.startsWith("宫位：") || line.startsWith("二十八宿：") ? "is-head" : ""}
            >
              {line}
            </div>
          ))}
        </div>
      ) : (
        <p className="suzhan-empty">宫宿：暂无数据</p>
      )}
    </>
  );
}

export function SuZhanGuolaoGodsList({ guolaoGods }: { guolaoGods?: SuZhanGuolaoGods | null }): ReactNode {
  return (
    <>
      <h4>吉凶（果老神煞）</h4>
      {guolaoGods?.ziGods ? (
        <ul className="suzhan-gods-list">
          {ZI_BRANCHES.map((zi) => {
            const row = guolaoGods.ziGods?.[zi];
            const good = row?.goodGods || [];
            const bad = row?.badGods || [];
            const neutral = row?.neutralGods || [];
            return good.length || bad.length || neutral.length ? (
              <li key={zi} data-suzhan-zigods={zi}>
                {zi}：吉 {good.join("、") || "无"}；凶 {bad.join("、") || "无"}；中 {neutral.join("、") || "无"}
              </li>
            ) : null;
          })}
        </ul>
      ) : (
        <p className="suzhan-empty">{notFetched("当前盘面暂未附带果老神煞表。")}</p>
      )}
    </>
  );
}

export function SuZhanProInspector({ model }: { model: SuZhanWorkbenchModel }): ReactNode {
  const [proTab, setProTab] = useState<EmbeddedProTab>("overview");
  const { statusText, infoRows, ready, mansionFacts, houseSuLines, guolaoGods, snapshotText } = model;
  return (
    <section className="suzhan-pro-inspector" aria-label="宿盘专业资料舱">
      <InspectorTabStrip
        aria-label="宿盘专业资料页签"
        value={proTab}
        onValueChange={(next) => setProTab(next as EmbeddedProTab)}
        items={[
          { value: "overview", label: "概览", id: "suzhan-pro-overview-tab", controlsId: "suzhan-pro-overview-panel" },
          { value: "mansions", label: "二十八宿", id: "suzhan-pro-mansions-tab", controlsId: "suzhan-pro-mansions-panel" },
          { value: "houses", label: "宫宿落度", id: "suzhan-pro-houses-tab", controlsId: "suzhan-pro-houses-panel" },
          { value: "snapshot", label: "神煞快照", id: "suzhan-pro-snapshot-tab", controlsId: "suzhan-pro-snapshot-panel" },
        ]}
      />
      <div
        role="tabpanel"
        id={`suzhan-pro-${proTab}-panel`}
        aria-labelledby={`suzhan-pro-${proTab}-tab`}
        className="suzhan-pro-tabpanel"
      >
        {proTab === "overview" && (
          <>
            <p role="status" className="suzhan-status suzhan-status-compact">{statusText}</p>
            <SuZhanOverviewCard infoRows={infoRows} />
          </>
        )}
        {proTab === "mansions" && <SuZhanMansionTable ready={ready} mansionFacts={mansionFacts} />}
        {proTab === "houses" && <SuZhanHouseLines houseSuLines={houseSuLines} />}
        {proTab === "snapshot" && (
          <>
            <SuZhanGuolaoGodsList guolaoGods={guolaoGods} />
            <h4>原始宿占快照</h4>
            <pre className="suzhan-snapshot" data-testid="suzhan-snapshot">{snapshotText || "暂无数据"}</pre>
          </>
        )}
      </div>
    </section>
  );
}
