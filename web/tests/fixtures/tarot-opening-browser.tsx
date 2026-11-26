import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { TarotCardsStage } from "../../src/renderers/tarot/TarotCardsStage";
import "../../src/styles/entry";
import "../../src/renderers/tarot/tarot-parity.css";

document.documentElement.dataset.theme = new URLSearchParams(location.search).get("theme") === "ink" ? "ink" : "paper";
const requestedSpread = new URLSearchParams(location.search).get("spread");
const spreadType = requestedSpread === "causal7" || requestedSpread === "three" ? requestedSpread : "opening_of_key";

function Fixture() {
  const [reading, setReading] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/predict/native", { method: "POST", signal: controller.signal,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        endpoint: "tarot/complete-core-reading", params: {
          deckId: "thoth", spreadType, seed: "synthetic-opening-check",
          settings: { sig: { mode: "manual", manualId: "wands_king" }, ookTable: "standard" },
          reportOptions: { clarifier: false },
        },
      }) }).then(response => response.json()).then(data => {
        if (data.ResultCode !== 0 || !data.Result?.reading) throw new Error("未取得原生结果");
        setReading(data.Result.reading);
      }).catch(reason => { if (!controller.signal.aborted) setError(String(reason)); });
    return () => controller.abort();
  }, []);
  return <div style={{ maxWidth: 900, margin: "auto", padding: 12 }}>
    <h1>{spreadType === "causal7" ? "因果七杯" : spreadType === "three" ? "三张牌阵" : "开钥分堆视图"}（合成输入）</h1>
    {error && <p role="alert">{error}</p>}
    <TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}} school="thoth"
      cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading, busy: !reading && !error, deckId: "thoth", spreadId: spreadType,
        onUnsupportedOrientation: () => {} }} />
  </div>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
