import { render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { QiMenMatrixView } from "../src/renderers/qimen/QiMenMatrixView";
import type { PalaceEvaluation } from "../src/renderers/qimen/qimenEvaluator";
import { applyScriptMode } from "../src/locale/scriptMode.js";

afterEach(async () => { await applyScriptMode("hans"); });

it("uses full star names when converting the Qimen one-character abbreviations", async () => {
  const evaluation = {
    pm: { key: "震", name: "震宫", number: 3 }, pKey: "震",
    tian: "庚", di: "乙", men: "伤门", xing: "天冲", shen: "太阴",
  } as PalaceEvaluation;
  const view = render(<QiMenMatrixView palaceEvaluations={[evaluation]} selectedPalace="震" setSelectedPalace={() => {}} />);
  await applyScriptMode("hant");
  const star = view.container.querySelector(".horosa-dunjia-pos-star")!;
  expect(star).toHaveTextContent("衝");
  expect(star).toHaveAttribute("title", "九星：天衝");
  await applyScriptMode("hans");
  expect(star).toHaveTextContent("冲");
  expect(evaluation.xing).toBe("天冲");
});
