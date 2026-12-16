import React from "react";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { buildQimenShenSha } from "../../platform/qimen/DunJiaCalc";
import { SHENSHA_DOC } from "./qimenConstants";
import {
  asString,
  isRecord,
  type QimenPanData,
  type QimenShenShaGroup,
  type QimenShenShaItem,
  type UnknownRecord,
} from "./qimenTypes";

function parseShenShaItem(raw: unknown, fallbackGroup = ""): QimenShenShaItem | null {
  if (!isRecord(raw)) return null;
  const name = asString(raw.name);
  if (!name) return null;
  return {
    group: asString(raw.group, fallbackGroup),
    name,
    value: raw.value == null ? "—" : String(raw.value),
  };
}

function resolveShenShaDisplay(pan: QimenPanData | undefined, gzStr: string): {
  source: UnknownRecord | null;
  derived: boolean;
  groups: QimenShenShaGroup[];
  items: QimenShenShaItem[];
} {
  const parsedGz = (() => {
    const pairs = gzStr.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥][年月日時时]?/g) || [];
    const byUnit: Record<string, string> = {};
    for (const raw of pairs) {
      const unit = raw.slice(-1);
      const key =
        unit === "年"
          ? "year"
          : unit === "月"
            ? "month"
            : unit === "日"
              ? "day"
              : unit === "時" || unit === "时"
                ? "time"
                : "";
      if (key && !byUnit[key]) byUnit[key] = raw.slice(0, 2);
    }
    return byUnit.day && byUnit.month && byUnit.year ? byUnit : null;
  })();

  const panShenSha = isRecord(pan?.shenSha) ? pan.shenSha : null;
  const source =
    panShenSha ??
    (parsedGz
      ? (() => {
          try {
            const built = buildQimenShenSha(parsedGz, null);
            return isRecord(built) ? built : null;
          } catch {
            return null;
          }
        })()
      : null);

  const derived = !panShenSha && Boolean(source);
  const groups: QimenShenShaGroup[] = Array.isArray(source?.groups)
    ? source.groups
        .filter((g): g is UnknownRecord => isRecord(g) && Array.isArray(g.items))
        .map((g) => {
          const groupName = asString(g.group);
          const rawItems = g.items as unknown[];
          const parsedItems = rawItems
            .map((entry) => parseShenShaItem(entry, groupName))
            .filter((entry): entry is QimenShenShaItem => entry !== null);
          return { group: groupName, items: parsedItems };
        })
        .filter((g) => g.items.length > 0)
    : [];

  const items: QimenShenShaItem[] = Array.isArray(source?.allItems)
    ? source.allItems
        .map((entry) => parseShenShaItem(entry))
        .filter((entry): entry is QimenShenShaItem => entry !== null)
    : groups.flatMap((g) => g.items);

  return { source, derived, groups, items };
}

export interface QiMenProShenShaTabProps {
  pan?: QimenPanData;
  gzStr: string;
  displayJiXing: string[];
  displayRuMu: string[];
  displayMenPo: string[];
  displayKongWang: string[];
  resolutionContent?: React.ReactNode;
}

export const QiMenProShenShaTab: React.FC<QiMenProShenShaTabProps> = ({
  pan,
  gzStr,
  displayJiXing,
  displayRuMu,
  displayMenPo,
  displayKongWang,
  resolutionContent,
}) => {
  const { source: shenShaSource, derived: shenShaDerived, groups: shenShaGroups, items: shenShaItems } =
    resolveShenShaDisplay(pan, gzStr);

  return (
    <div className="qimen-pro-stack">
      <InspectorSection
        title="盘面诸神煞速览"
        description={
          shenShaSource && shenShaItems.length > 0
            ? shenShaDerived
              ? "本盘四柱·神煞表推得"
              : "日干/日支/月支/年支全量"
            : undefined
        }
      >
        {shenShaItems.length === 0 ? (
          <p role="status" className="qimen-muted-copy">
            暂无数据：当前盘面暂未包含神煞数据，且四柱未齐暂无法按神煞表推算。
          </p>
        ) : shenShaGroups.length > 0 ? (
          <div className="qimen-shensha-groups">
            {shenShaGroups.map((group) => (
              <section key={group.group} className="qimen-shensha-group" aria-label={`神煞·${group.group}`}>
                <div className="qimen-shensha-group-title">{group.group}</div>
                <div className="qimen-shensha-grid">
                  {group.items.map((item) => {
                    const doc = SHENSHA_DOC[item.name] || { luck: "中", brief: "" };
                    const toneClass = doc.luck === "吉" ? "is-lucky" : doc.luck === "凶" ? "is-danger" : "is-neutral";
                    return (
                      <div key={`${group.group}-${item.name}`} className="qimen-shensha-item" title={doc.brief}>
                        <span className={`qimen-shensha-name ${toneClass}`}>{item.name}-</span>
                        <span className="qimen-shensha-val">{item.value}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="qimen-shensha-grid">
            {shenShaItems.map((item) => {
              const doc = SHENSHA_DOC[item.name] || { luck: "中", brief: "" };
              const toneClass = doc.luck === "吉" ? "is-lucky" : doc.luck === "凶" ? "is-danger" : "is-neutral";
              return (
                <div key={item.name} className="qimen-shensha-item" title={doc.brief}>
                  <span className={`qimen-shensha-name ${toneClass}`}>{item.name}-</span>
                  <span className="qimen-shensha-val">{item.value}</span>
                </div>
              );
            })}
          </div>
        )}
      </InspectorSection>

      {resolutionContent ?? (
        <InspectorSection title="六害化解与调理对策">
          <div className="qimen-resolution-list">
            {[
              { key: "jiXing", label: "击刑", items: displayJiXing, advice: "以合解刑，引通关之气或安放对应生肖合化之物。" },
              { key: "ruMu", label: "入墓", items: displayRuMu, advice: "冲墓破局，行事宜缓，避开入墓方位之死门。" },
              { key: "menPo", label: "门迫", items: displayMenPo, advice: "制门生宫，选择通关之神煞生助宫位。" },
              { key: "kongWang", label: "空亡", items: displayKongWang, advice: "填实冲实，待出空或冲实之时方可动作。" },
            ]
              .filter((row) => row.items.length > 0)
              .map((row) => (
                <div key={row.key} className="qimen-resolution-row">
                  <strong>{row.label}化解：</strong>
                  <span>{row.advice}</span>
                  <small>本盘检出：{row.items.join("、")}</small>
                </div>
              ))}
            {displayJiXing.length + displayRuMu.length + displayMenPo.length + displayKongWang.length === 0 && (
              <p role="status" className="qimen-muted-copy">
                本盘未检出击刑、入墓、门迫、空亡，不套用通用化解文案。
              </p>
            )}
          </div>
        </InspectorSection>
      )}
    </div>
  );
};
