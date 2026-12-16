import { Table as SharedTable } from "@/components/ui/table";
import { msg } from "../../platform/dice/diceCore.js";
import * as AstroText from "../../renderers/astroClassical/astroText.js";
import { AstroDiceTriad, PlanetIcon, ZodiacIcon } from "../../components/shared";
import {
  DICE_STYLES,
  type DiceCastState,
  type DiceChartEnvelope,
  type DiceMeaningTip,
} from "./dicePanelModel";

const astroMsg = AstroText.AstroMsg as Record<string, string>;
const astroMsgCn = AstroText.AstroMsgCN as Record<string, string>;

export function OriginalLinesTable({ lines, label }: { lines: string[]; label: string }) {
  if (!Array.isArray(lines) || lines.length < 3) return null;
  const cells = lines.map((line) => line.split("|").slice(1, -1).map((c) => c.trim()));
  const head = cells[0] || [];
  const body = cells.slice(2);
  return (
    <SharedTable density="compact" containerProps={{ style: { overflowX: "auto", marginTop: 4 } }} aria-label={label}>
      <thead><tr>{head.map((c, i) => <th key={i} style={{ ...DICE_STYLES.cell, opacity: 0.7, textAlign: "left" }}>{c}</th>)}</tr></thead>
      <tbody>{body.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} style={DICE_STYLES.cell}>{c}</td>)}</tr>)}</tbody>
    </SharedTable>
  );
}

export function DiceBoardsSection({
  skyChart,
  skySourceLabel,
  skyObjectLines,
  skyAspectLines,
  skyError,
  skyStatus,
  diceChart,
  hasFetchedDice,
  diceObjectLines,
  diceAspectLines,
  diceError,
  diceStatus,
  cast,
}: {
  skyChart: DiceChartEnvelope | null;
  skySourceLabel: string;
  skyObjectLines: string[];
  skyAspectLines: string[];
  skyError: string | null;
  skyStatus: string;
  diceChart: DiceChartEnvelope | null;
  hasFetchedDice: boolean;
  diceObjectLines: string[];
  diceAspectLines: string[];
  diceError: string | null;
  diceStatus: string;
  cast: DiceCastState | null;
}) {
  return (
    <section style={DICE_STYLES.section} aria-label="骰子盘与天象盘">
      <h3 style={DICE_STYLES.head}>骰子盘 / 天象盘</h3>

      <div aria-label="天象盘" style={{ marginTop: 4 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600 }}>天象盘（该起盘时地的真实星盘）</div>
        {skyChart ? (
          <>
            <p style={{ ...DICE_STYLES.note, margin: "2px 0 0" }}>
              来源：{skySourceLabel} · 宫制 {String(skyChart?.chart?.hsys ?? "暂无数据")}
            </p>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>宫位与星体</div>
            <OriginalLinesTable lines={skyObjectLines} label="天象盘宫位与星体" />
            {skyAspectLines.length ? (
              <>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>相位</div>
                <OriginalLinesTable lines={skyAspectLines} label="天象盘相位" />
              </>
            ) : null}
          </>
        ) : (
          <p style={DICE_STYLES.note} role={skyError ? "alert" : "status"} aria-label="天象盘暂无数据">{skyStatus}</p>
        )}
      </div>

      <div aria-label="骰子盘" style={{ marginTop: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600 }}>骰子盘（掷出星/座/宫重定位盘）</div>
        {diceChart ? (
          <>
            <p style={{ ...DICE_STYLES.note, margin: "2px 0 0" }}>
              来源：{hasFetchedDice ? "骰子盘按本次投掷实算" : "本次投掷结果"}
            </p>
            <OriginalLinesTable lines={diceObjectLines} label="骰子盘宫位与星体" />
            {diceAspectLines.length ? <OriginalLinesTable lines={diceAspectLines} label="骰子盘相位" /> : null}
          </>
        ) : (
          <p style={DICE_STYLES.note} role={diceError ? "alert" : "status"} aria-label="骰子盘暂无数据">
            {diceStatus}
            {cast ? `（本掷：${astroMsgCn[cast.planet] || cast.planet} · ${astroMsgCn[cast.sign] || cast.sign} · House${cast.house + 1}）` : ""}
          </p>
        )}
      </div>
    </section>
  );
}

export function DiceResultSection({
  cast,
  questionText,
  dicePending,
  meaning,
}: {
  cast: DiceCastState | null;
  questionText: string;
  dicePending: boolean;
  meaning: { planet: DiceMeaningTip | null; sign: DiceMeaningTip | null; house: DiceMeaningTip | null } | null;
}) {
  if (!cast) {
    return (
      <section style={DICE_STYLES.section} role="status" aria-label="骰子未投掷">
        <h3 style={DICE_STYLES.head}>未投掷</h3>
        <p style={DICE_STYLES.note}>点击「投掷」即可现场掷出行星、星座与宫位组合，并为你生成对应的骰子盘与释义。</p>
      </section>
    );
  }
  const houseKey = `House${cast.house + 1}`;
  const meaningRows: readonly (readonly [string, DiceMeaningTip | null | undefined])[] = [
    ["行星", meaning?.planet],
    ["星座", meaning?.sign],
    ["宫位", meaning?.house],
  ];
  return (
    <section style={DICE_STYLES.section} aria-label="骰子结果" data-planet-id={cast.planet} data-sign-id={cast.sign} data-house-index={String(cast.house)} data-roll-id={cast.rollId}>
      <h3 style={DICE_STYLES.head}>骰子结果（{questionText.trim() || "未填写问句"}）</h3>
      <AstroDiceTriad
        planet={cast.planet}
        sign={cast.sign}
        house={cast.house}
        planetLabel={astroMsgCn[cast.planet] || cast.planet}
        signLabel={astroMsgCn[cast.sign] || cast.sign}
        houseLabel={astroMsg[houseKey]}
        planetFallback={astroMsg[cast.planet]}
        rollKey={cast.rollId}
        className={dicePending ? "xy-dice-triad--rolling" : undefined}
      />
      <p style={DICE_STYLES.line}>
        <span className="sr-only">{astroMsg[cast.planet]}</span>
        <PlanetIcon planet={cast.planet} size="1.05em" />{" "}
        {astroMsgCn[cast.planet] || cast.planet}
        {"　"}
        <span className="sr-only">{astroMsg[cast.sign]}</span>
        <ZodiacIcon sign={cast.sign} size="1.05em" />{" "}
        {astroMsgCn[cast.sign] || cast.sign}
        {"　"}
        {astroMsg[houseKey]}
      </p>
      <p style={DICE_STYLES.note}>落宫：第 {cast.house + 1} 宫（{astroMsg[houseKey]}），符号与星盘一致。</p>
      <div aria-label="骰子结果释义">
        {meaningRows.map(([label, tip]) => (
          <p key={label} style={DICE_STYLES.line}>
            <b>{label}</b>
            {tip ? ` · ${tip.title}：${(tip.tips || []).join("；")}` : "：暂无释义"}
          </p>
        ))}
      </div>
      <p style={DICE_STYLES.note}>掷出星符号：{msg(cast.planet)}；星座符号：{msg(cast.sign)}；宫位：{msg(houseKey)}</p>
    </section>
  );
}
