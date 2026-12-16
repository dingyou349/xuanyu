import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { ShuSuanBoard } from "/src/renderers/shusuan/ShuSuanBoard.tsx";
import { XianQinPanel } from "/src/renderers/xianqin/XianQinPanel.tsx";
import { XianQinWorkbench } from "/src/renderers/xianqin/XianQinWorkbench.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));
const base = { date: "1988-04-30", time: "10:00:00", zone: "+08:00", gender: "female" };
const calls = [];
const originalFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (url, options = {}) => {
  if (String(url).endsWith("/api/v1/predict/native")) {
    const request = JSON.parse(options.body); calls.push(request);
    const sections = [{ title: "三星·元辰", rows: [{ label: "元辰禽", value: "氐土貉" }] },
      { title: "大限", rows: [{ label: "行限方向", value: "逆行" }] },
      { title: "流年小限", rows: [{ label: "1岁", value: "参水猿" }] },
      { title: "神煞·待校", rows: [{ label: "孤辰", value: "巳宫" }] }];
    const result = { sections, snapshot: "合成快照" };
    if (request.endpoint === "mingother/xianqin/main") {
      Object.assign(result, {
        dateStr: base.date,
        timeStr: base.time,
        lunar: { year: 1988, month: 3, day: 15 },
        palaceCards: Array.from("子丑寅卯辰巳午未申酉戌亥", (branch) => ({ branch, name: "命宫", stars: ["氐土貉"] })),
        xianqin: { stars: { ming_xing: "氐土貉" }, palaces: {}, basic_info: { san_yuan: "上元" } },
      });
    }
    return Promise.resolve(new Response(JSON.stringify({ ResultCode: 0, Result: result }), { status: 200, headers: { "Content-Type": "application/json" } }));
  }
  return originalFetch(url, options);
};
const find = (container, selector, text) => [...container.querySelectorAll(selector)].find((node) => node.textContent.trim() === text);
const rect = (node) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, height: r.height }; };
const input = (node, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); };

let tiebanRecalculation;
function TiebanFixture() {
  const [chart, setChart] = useState({ kind: "tieban", name: "合成", params: base, result: {} });
  return <ShuSuanBoard chart={chart} onRecalculate={(params) => {
    tiebanRecalculation = params;
    setChart(previous => ({ ...previous, params: { ...previous.params, ...params }, result: {
      tieban: { methodLabel: "扣入法" },
      sections: [{ title: "命身刻分", rows: [{ label: "刻", value: "正四刻" }] },
        { title: "六亲佐证", rows: [{ label: "父亲生年", value: "1960" }] },
        { title: "紫微安星", rows: [{ label: "紫微", value: "戌" }] }], snapshot: "合成快照",
    } }));
  }} />;
}
const waitFor = async (predicate, label) => {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await pause(50); }
  throw Error(`等待${label}超时`);
};
async function run(theme) {
  applyThemeCssVariables(theme);
  tiebanRecalculation = undefined;
  flushSync(() => root.render(<TiebanFixture key={theme} />));
  await waitFor(() => !!doc.querySelector('[aria-label="铁板神数盘面"]'), "铁板工作台");
  const phone = innerWidth < 768;
  const settingsButton = doc.querySelector('[aria-label="数算参数"]');
  if (phone) {
    if (!settingsButton) throw Error("缺少数算参数入口");
    settingsButton.click();
    await waitFor(() => settingsButton.getAttribute("aria-expanded") === "true", "数算参数抽屉");
  }
  const settings = doc.querySelector('[aria-label="数算设置"]');
  const father = doc.getElementById("tieban-fatherBirthYear");
  if (!settings || !father) throw Error("缺少铁板参数");
  father.scrollIntoView({ block: "center" });
  const inputRect = rect(father);
  input(father, "1960"); await pause();
  const execute = find(settings, "button", "起盘");
  if (!execute) throw Error("缺少铁板起盘按钮");
  execute.click();
  await waitFor(() => !!tiebanRecalculation && doc.querySelector('[aria-label="铁板神数盘面"]')?.textContent.includes("正四刻"), "铁板结果");
  const board = doc.querySelector('[aria-label="铁板神数盘面"]');
  const core = board.textContent.includes("正四刻") && board.textContent.includes("1960");
  if (phone) {
    doc.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await waitFor(() => settingsButton.getAttribute("aria-expanded") === "false", "关闭参数抽屉");
    const detailsButton = doc.querySelector('[aria-label="数算判读"]');
    if (!detailsButton) throw Error("缺少数算判读入口");
    detailsButton.click();
    await waitFor(() => detailsButton.getAttribute("aria-expanded") === "true", "数算判读抽屉");
  }
  const panel = doc.querySelector('[aria-label="数算信息"]');
  const palaceTab = panel && find(panel, '[role="tab"]', "宫位");
  if (!palaceTab) throw Error("缺少铁板宫位页签");
  palaceTab.click(); await pause();
  const palace = panel.textContent.includes("紫微安星") && panel.textContent.includes("戌");
  const tieban = { core, palace, input: inputRect, panel: rect(panel), bodyWidth: doc.documentElement.scrollWidth, recalculation: tiebanRecalculation };

  flushSync(() => root.render(<XianQinPanel chart={{ kind: "xianqin", params: base }} />)); await pause(600);
  find(doc, '[role="tab"]', "星禽").click(); await pause(800);
  const stars = doc.body.textContent.includes("氐土貉");
  find(doc, '[role="tab"]', "运限").click(); await pause(300);
  const xianqin = { stars, limits: doc.body.textContent.includes("逆行") && doc.body.textContent.includes("巳宫"), bodyWidth: doc.documentElement.scrollWidth, request: calls.at(-1) };

  flushSync(() => root.render(<div className="xy-legacy-panel">
    <div className="result-structured-stage" style={phone ? undefined : { height: 640 }}>
      <XianQinWorkbench chart={{ kind: "xianqin", name: "合成", params: base, result: {} }} />
    </div>
  </div>));
  await waitFor(() => doc.querySelector('[aria-label="演禽十二宫"]'), "演禽十二宫盘面");
  const palaceBoard = doc.querySelector('[aria-label="演禽十二宫"]');
  const middle = palaceBoard.closest(".cetian-main");
  const palaceLayout = { board: rect(palaceBoard), middle: rect(middle), palaceCount: palaceBoard.querySelectorAll(".cetian-palace").length };
  if (!phone) {
    const frame = middle.closest(".result-structured-stage");
    frame.style.width = "790px";
    frame.style.height = "471px";
    palaceLayout.compact = {
      heightDifference: Math.abs(rect(palaceBoard).height - rect(middle).height),
      overwideFooters: [...palaceBoard.querySelectorAll("footer")].filter(footer => footer.scrollWidth > footer.clientWidth + 1).length,
    };
  }
  return { tieban, xianqin, palaceLayout };
}

(async () => {
  const ink = await run("ink"); const paper = await run("paper");
  doc.getElementById("result").textContent = JSON.stringify({ width: innerWidth, ink, paper });
})().catch((error) => { doc.getElementById("result").textContent = JSON.stringify({ error: String(error?.stack || error) }); });
