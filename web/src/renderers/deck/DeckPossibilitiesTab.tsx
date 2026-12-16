import React from "react";
import { AstroMsg, AstroTxtMsg } from "../astro/astroClassicalBridge";
import { asNullableRecord, asRecord, type AstroRecord } from "../astro/astroTypes";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import {
  appendPlanetHouseInfoById,
  splitPlanetHouseInfoText,
} from "../../ai/original/astro/planetHouseInfo";

export interface DeckPossibilitiesTabProps {
  chartData?: unknown;
  showPlanetHouseInfo?: boolean | number;
}

const GLYPH_FONT = "ywastro, ywastrochart, sans-serif";
const NORMAL_FONT = "var(--xy-font-ui, 'Helvetica Light', 'PingFang SC', sans-serif)";

function globalSetupFlag(name: string): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = asNullableRecord(JSON.parse(raw));
    return !!(setup && (setup[name] === 1 || setup[name] === true));
  } catch {
    return false;
  }
}

function PlanetSignTitle({
  id,
  chartObj,
  showPlanetHouseInfo,
}: {
  id: string;
  chartObj: AstroRecord;
  showPlanetHouseInfo: boolean | number;
}) {
  const rawLabel = AstroMsg[id] !== undefined ? AstroMsg[id] : id;
  const one = splitPlanetHouseInfoText(
    appendPlanetHouseInfoById(rawLabel, chartObj, id, showPlanetHouseInfo),
  );
  return (
    <span className="pos-planet-sign-title">
      <PlanetIcon
        planet={id}
        size={16}
        fallback={<span style={{ fontFamily: GLYPH_FONT }}>{one.label}</span>}
      />
      {one.info ? (
        <span className="pos-planet-sign-info" style={{ fontFamily: NORMAL_FONT }}>{`(${one.info})`}</span>
      ) : null}
      <span className="pos-planet-sign-zh" style={{ fontFamily: NORMAL_FONT }}>{`(${AstroTxtMsg[id] || id})`}</span>
    </span>
  );
}

export function DeckPossibilitiesTab({
  chartData,
  showPlanetHouseInfo,
}: DeckPossibilitiesTabProps) {
  const env = asRecord(chartData);
  const chartObj = asNullableRecord(env.result) ?? env;
  const predict = asRecord(chartObj.predict);
  const raw = asNullableRecord(predict.PlanetSign);
  const keys = raw ? Object.keys(raw) : [];
  const houseInfo =
    showPlanetHouseInfo !== undefined
      ? showPlanetHouseInfo
      : globalSetupFlag("showPlanetHouseInfo");

  return (
    <div className="deck-tab-content deck-possibilities-pane">
      {!raw || keys.length === 0 ? (
        <p role="status" className="pos-planet-sign-empty">
          暂无可能性数据
        </p>
      ) : (
        <div className="pos-planet-sign-cards" aria-label="行星落座可能性解读">
          {keys.map((key) => {
            const list = Array.isArray(raw[key]) ? raw[key] : [];
            return (
              <section className="pos-planet-sign-card" key={key} aria-label={`可能性 ${key}`}>
                <h5 className="pos-planet-sign-card-title">
                  <PlanetSignTitle id={key} chartObj={chartObj} showPlanetHouseInfo={houseInfo} />
                </h5>
                <ul className="pos-planet-sign-list">
                  {list.map((item, idx) => (
                    <li key={`${key}_${idx}`}>{typeof item === "string" ? item : String(item)}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
