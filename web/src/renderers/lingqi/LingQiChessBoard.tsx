import { Button } from "@/components/ui/button";
import type { CSSProperties } from "react";
import type { GuaInfo } from "./lingqiConstants";

export type LingQiCoins = { upper: boolean[]; middle: boolean[]; lower: boolean[] };
const FLIP_DURATION_MS = 520;
const FLIP_STAGGER_MS = 22;
export const LINGQI_TOSS_MS = FLIP_DURATION_MS + 11 * FLIP_STAGGER_MS;

export function LingQiChessBoard({ coins, counts, toggleCoin, manualMode, gua, busy, tossing, status, onCast }: {
  coins: LingQiCoins;
  counts: { u: number; m: number; l: number };
  toggleCoin: (group: keyof LingQiCoins, index: number) => void;
  manualMode: boolean;
  gua: GuaInfo | null;
  busy: boolean;
  tossing: boolean;
  status: string;
  onCast?: () => void;
}) {
  const hasReading = !!gua;
  const rows = [
    { key: "upper" as const, label: "上", role: "君 · 天", count: counts.u },
    { key: "middle" as const, label: "中", role: "臣 · 人", count: counts.m },
    { key: "lower" as const, label: "下", role: "民 · 地", count: counts.l },
  ];
  return <main className="lingqi-board" aria-label="灵棋盘" aria-busy={busy || undefined} data-tossing={tossing || undefined}>
    <header className="lingqi-board-head">
      <div className="min-w-0"><h2>灵棋盘 · 十二棋</h2>{gua?.pattern && <p>{gua.pattern}</p>}</div>
      {onCast && <Button variant="default" onClick={onCast} disabled={manualMode || busy} type="button">掷棋起卦</Button>}
    </header>
    <div className="lingqi-board-rows">
      {rows.map((row, rowIndex) => <div className="lingqi-row" role="group" aria-label={`${row.label}位 · ${row.role}`} key={row.key}>
        <div className="lingqi-row-label">
          <strong>{row.label}</strong><span>{row.role}</span><small>{hasReading ? `${row.count} 枚` : "—"}</small>
        </div>
        <div className="lingqi-coins">{coins[row.key].map((face, index) => <Button unstyled type="button" key={index}
          disabled={!manualMode || !hasReading} aria-pressed={manualMode && hasReading ? face : undefined}
          className="lingqi-coin" data-face={tossing ? "tossing" : !hasReading ? "empty" : face ? "front" : "back"}
          style={tossing ? {
            "--lingqi-coin-duration": `${FLIP_DURATION_MS}ms`,
            "--lingqi-coin-delay": `${(rowIndex * 4 + index) * FLIP_STAGGER_MS}ms`,
          } as CSSProperties : undefined}
          aria-label={`${row.label}位第${index + 1}枚 · ${tossing ? "抛掷中" : !hasReading ? "未起卦" : face ? "字面朝上" : "覆"}`}
          title={hasReading ? (face ? `正面：${row.label}` : "背面：空") : undefined} onClick={() => toggleCoin(row.key, index)}>
          {hasReading && face ? row.label : ""}
        </Button>)}</div>
      </div>)}
    </div>
    <footer className="lingqi-board-summary" data-ready={hasReading || undefined}>
      {gua ? <div className="lingqi-board-result">
        <div className="lingqi-result-identity"><span>第 {gua.index} 卦</span><h3>{gua.name}卦</h3>{gua.xiang && <span>{gua.xiang}之象</span>}</div>
        {gua.attr && <p>{gua.attr}</p>}
        {manualMode && <p>手动摆棋中，点按棋子翻面。</p>}
      </div> : status ? <p className="lingqi-board-note" role="status">{status}</p> : <p className="lingqi-board-note">可重新掷棋或调整参数。</p>}
    </footer>
  </main>;
}
