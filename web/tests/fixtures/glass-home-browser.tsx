import React from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/entry";
import { AppShell } from "../../src/shell/AppShell";
import { HomeHero } from "../../src/pages/home/HomeHero";
import { applyAppTheme } from "../../src/design/theme";
import { applyPaperTone } from "../../src/shell/appearance";

const output = document.querySelector("#result")!;
const pause = (ms = 200) => new Promise<void>(resolve => setTimeout(resolve, ms));
async function until(predicate: () => boolean, label: string) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (predicate()) return;
    await pause(100);
  }
  throw Error("Timed out waiting for " + label);
}
const rect = (element: Element) => {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
};
function titleLines(title: HTMLElement) {
  const node = title.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) throw Error("Missing title text");
  const range = document.createRange(), lines: { top: number; text: string }[] = [];
  for (let index = 0; index < (node.textContent?.length ?? 0); index++) {
    range.setStart(node, index); range.setEnd(node, index + 1);
    const top = Math.round(range.getBoundingClientRect().top);
    let line = lines.find(item => item.top === top);
    if (!line) { line = { top, text: "" }; lines.push(line); }
    line.text += node.textContent![index];
  }
  return lines.map(line => line.text);
}
function snapshot() {
  const hero = document.querySelector<HTMLElement>(".xy-home-hero")!;
  const title = hero.querySelector<HTMLElement>(".xy-hero-title")!;
  const style = getComputedStyle(hero);
  const swatch = document.createElement("span");
  swatch.hidden = true;
  swatch.style.backgroundColor = "var(--xy-hero-surface-end)";
  hero.append(swatch);
  const gradientEnd = getComputedStyle(swatch).backgroundColor;
  swatch.remove();
  const almanac = hero.querySelector(".xy-hero-almanac-strip");
  const controls = [...hero.querySelectorAll<HTMLButtonElement>("button")];
  return { hero: rect(hero), background: style.backgroundColor, gradientEnd, image: style.backgroundImage,
    blur: style.backdropFilter, canvases: hero.querySelectorAll("canvas").length,
    rings: ["::before", "::after"].map((pseudo) => {
      const ring = getComputedStyle(hero, pseudo);
      return { width: parseFloat(ring.width), border: ring.borderTopStyle, pointer: ring.pointerEvents };
    }),
    titleColor: getComputedStyle(title).color, viewport: innerWidth, titleLines: titleLines(title),
    textColors: [...hero.querySelectorAll(".xy-hero-title, .xy-eyebrow, .xy-hero-sub, .xy-term-line")].map(element => getComputedStyle(element).color),
    almanac: almanac && { background: getComputedStyle(almanac).backgroundColor,
      colors: [almanac, ...almanac.querySelectorAll(".xy-hero-almanac-date, em")].map(element => getComputedStyle(element).color) },
    controls: controls.map(button => ({ ...rect(button), color: getComputedStyle(button).color, background: getComputedStyle(button).backgroundColor })),
    scrollWidth: document.documentElement.scrollWidth };
}
async function main() {
  applyAppTheme("ink");
  let quickCastCalls = 0, browseCalls = 0;
  const app = document.querySelector<HTMLElement>("#app")!;
  app.dataset.fixtureStage = "rendering";
  const root = createRoot(app);
  root.render(<AppShell page="techniques" onNavigate={() => {}} onMore={() => {}} moreOpen={false} onCloseMore={() => {}}>
    <HomeHero onQuickCast={() => quickCastCalls++} onBrowse={() => browseCalls++} showAlmanac={innerWidth < 1024} />
  </AppShell>);
  await until(() => document.querySelector(".xy-home-hero") !== null, "the home hero");
  app.dataset.fixtureStage = "sampling";
  const highContrast = matchMedia("(forced-colors: active)").matches;
  const ink = snapshot();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".xy-home-hero button")];
  const browse = buttons.find(button => button.textContent?.includes("浏览全部技法"))!;
  browse.focus();
  const focused = document.activeElement === browse;
  browse.click();
  buttons.find(button => button.textContent?.includes("遁甲 · 此刻起局"))!.click();
  applyAppTheme("paper"); applyPaperTone("paper", "xuan");
  await pause();
  const xuan = snapshot();
  applyPaperTone("paper", "snow");
  await pause();
  const snow = snapshot();
  root.unmount();
  output.textContent = JSON.stringify({ ink, xuan, snow, focused, quickCastCalls, browseCalls, highContrast });
}
main().catch(error => { output.textContent = JSON.stringify({ error: String(error), stack: error?.stack }); });
