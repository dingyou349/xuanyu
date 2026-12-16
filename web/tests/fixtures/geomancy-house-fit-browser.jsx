import React from "react";
import { createRoot } from "react-dom/client";
import { GeoMancyHouseLayouts } from "../../src/renderers/geomancy/GeomancyHouseLayouts";
import { GeoMancyHouseWheel } from "../../src/renderers/geomancy/GeomancyHouseWheel";
import "../../src/renderers/geomancy/geomancy-shield.css";
const doc = globalThis.document;
const fig = { nameZh: "大吉", nameEn: "Fortuna Maior", displayName: "Fortuna Maior", dots: [1, 0, 1, 0] };
const reading = { houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, figure: fig, sign: "Aries" })),
  settings: { direction: "LTR" }, judge: fig, leftWitness: fig, rightWitness: fig };
for (const layout of ["square", "north", "medieval"]) createRoot(doc.getElementById(layout)).render(<GeoMancyHouseLayouts reading={reading} layout={layout} />);
const boundedContainer = doc.getElementById("bounded");
createRoot(boundedContainer).render(<GeoMancyHouseLayouts reading={reading} layout="north" fitHeight />);
const wheelContainer = doc.getElementById("narrow-wheel");
createRoot(wheelContainer).render(<GeoMancyHouseWheel reading={reading} />);
const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
await frame(); await frame();
const measure = (id) => {
  const region = doc.querySelector("#" + id + " [role=region]"), board = region.firstElementChild;
  const a = region.getBoundingClientRect(), b = board.getBoundingClientRect();
  const content = board.firstElementChild.getBoundingClientRect();
  return { region: a.width, regionHeight: a.height, board: b.width, boardHeight: b.height,
    left: b.left - a.left, right: a.right - b.right, bottom: b.bottom - content.bottom, scroll: region.scrollWidth, client: region.clientWidth };
};
const initial = { square: measure("square"), north: measure("north"), medieval: measure("medieval") };
const button = doc.querySelector("#square button");
if (button) { button.click(); await frame(); }
const full = measure("square");
if (button) { button.click(); await frame(); }
const fitted = measure("square");
doc.getElementById("square").style.width = "500px";
await frame(); await frame();
const resized = measure("square");
const outside = ["north", "medieval"].flatMap((id) => {
  const board = doc.querySelector("#" + id + " .xy-geomancy-poly-board").getBoundingClientRect();
  return [...doc.querySelectorAll("#" + id + " .xy-geomancy-poly-cell")].filter((cell) => {
    const rect = cell.getBoundingClientRect();
    return rect.left < board.left - 1 || rect.right > board.right + 1 || rect.top < board.top - 1 || rect.bottom > board.bottom + 1;
  }).map((cell) => id + ":" + cell.getAttribute("data-house-cell"));
});
const bounded = measure("bounded");
const boundedSizeToggle = boundedContainer.querySelector("button");
boundedSizeToggle?.click(); await frame();
const boundedFull = measure("bounded");
boundedSizeToggle?.click(); await frame();
const restored = measure("bounded");
boundedContainer.style.height = "650px";
await frame(); await frame();
const taller = measure("bounded");
const narrowWheel = {
  tableRows: wheelContainer.querySelector('table[aria-label="地占十二宫盘数据"] tbody')?.rows.length,
  horizontalOverflow: wheelContainer.scrollWidth - wheelContainer.clientWidth,
};
doc.getElementById("result").textContent = JSON.stringify({ initial, full, fitted, resized, outside, button: !!button, bounded, boundedFull, restored, taller, narrowWheel });
