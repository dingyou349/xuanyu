import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { DivinationTimeField, type DivinationMoment } from "../../src/renderers/horary/DivinationTimeField";
import { applyThemeCssVariables } from "../../src/theme";
import "../../src/styles/entry";

function Fixture() {
  const [value, setValue] = useState<DivinationMoment>({ date: "2026-11-03", time: "21:23:43", zone: "+08:00" });
  useEffect(() => {
    document.documentElement.dataset.theme = "ink";
    document.documentElement.dataset.horosaAppearance = "dark";
    document.body.dataset.horosaAppearance = "dark";
    applyThemeCssVariables("ink");
  }, []);
  return <main style={{ padding: 40, maxWidth: 640, margin: "0 auto" }}>
    <h1>占断时间交互验证</h1>
    <DivinationTimeField label="卜卦" value={value} onCommit={setValue} />
    <p>当前值：<output aria-label="当前值">{value.date} {value.time} {value.zone}</output></p>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
