import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

const figure = (i: number) => ({ nameZh: `图${i}`, nameEn: `Figure${i}`, dots: [1, 0, 1, 0] });
const figures16 = Array.from({ length: 16 }, (_, i) => figure(i + 1));
const triads = [
  ["母一母二→甥一", 1, 2, 9], ["母三母四→甥二", 3, 4, 10],
  ["女一女二→甥三", 5, 6, 11], ["女三女四→甥四", 7, 8, 12],
  ["甥一甥二→右证", 9, 10, 13], ["甥三甥四→左证", 11, 12, 14],
  ["右证左证→判官", 13, 14, 15],
].map(([label, a, b, child]) => ({ label, parents: [`Figure${a}`, `Figure${b}`], child: `Figure${child}` }));
const reading = {
  seed: 19900101,
  figures16,
  motherFigures: figures16.slice(0, 4), daughterFigures: figures16.slice(4, 8), nieceFigures: figures16.slice(8, 12),
  rightWitness: figures16[12], leftWitness: figures16[13], judge: figures16[14], reconciler: figures16[15],
  settings: { direction: "LTR", mark_style: "dots" },
  technique: {
    shield_triads: triads,
    via_elements: {
      fire: { traceable: true, path: ["Figure15", "Figure13", "Figure9", "Figure1"], through: true, terminus: { position: 1, side: "self" } },
      air: { traceable: false, path: [], through: false },
      water: { traceable: true, path: ["Figure15", "Figure14"], through: false, broken_at: "证" },
      earth: { traceable: true, path: ["Figure15"], through: false, broken_at: "判官" },
    },
  },
};
const result = { reading, figures: [{ ...figure(99), nameZh: "静态目录" }] };
const openPyramid = () => fireEvent.click(within(screen.getByRole("group", { name: "地占盘式" })).getByRole("button", { name: "金字塔盘" }));

afterEach(cleanup);

describe("地占金字塔盘", () => {
  it("以当前起盘生成树和四条实际寻源线展示，支持键盘选择父子三元与寻源线，不触发重算", async () => {
    const recalculate = vi.fn();
    render(<GeoMancyBoard result={result} onRecalculate={recalculate} />);
    openPyramid();
    const tree = screen.getByRole("group", { name: "地占金字塔生成树" });
    expect(tree.textContent).toContain("图1");
    expect(tree.textContent).toContain("图15");
    expect(tree.textContent).not.toContain("静态目录");
    expect(screen.getByText(/火线贯通.*盾位1/)).toBeTruthy();
    expect(tree.querySelector('[data-node="t0"]')?.classList.contains("is-onpath")).toBe(true);
    const node = screen.getByRole("button", { name: "甥一 图9 溯源" });
    node.focus();
    fireEvent.keyDown(node, { key: "Enter" });
    expect(node.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/亲缘三元 母一母二→甥一.*Figure1.*Figure2.*Figure9/)).toBeTruthy();
    expect(tree.querySelector('[data-node="t0"]')?.classList.contains("is-source")).toBe(true);
    expect(tree.querySelector('[data-link="n0-t0"]')?.classList.contains("is-triad")).toBe(true);
    fireEvent.keyDown(node, { key: " " });
    expect(node.getAttribute("aria-pressed")).toBe("false");
    const fire = screen.getByRole("radio", { name: "火线" });
    const air = screen.getByRole("radio", { name: "风线" });
    expect(fire).toBeChecked();
    fire.focus();
    fireEvent.keyDown(fire, { key: "ArrowRight" });
    await waitFor(() => expect(air).toHaveFocus());
    expect(air).toBeChecked();
    expect(screen.getByText(/风线.*不可由此寻源/)).toBeTruthy();
    expect(tree.querySelector('[data-node="t0"]')?.classList.contains("is-onpath")).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "水线" }));
    expect(screen.getByText(/水线断于证/)).toBeTruthy();
    expect(tree.querySelector('[data-node="lw"]')?.classList.contains("is-onpath")).toBe(true);
    expect(screen.getByText(/调和者\(盘外\)/)).toBeTruthy();
    fireEvent.click(node);
    fireEvent.click(screen.getByRole("button", { name: "十二宫盘" }));
    openPyramid();
    expect(screen.getByRole("radio", { name: "水线" })).toBeChecked();
    expect(screen.getByRole("button", { name: "甥一 图9 溯源" }).getAttribute("aria-pressed")).toBe("true");
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("从判读的亲缘三元直接定位生成树对应节点", () => {
    render(<GeoMancyBoard result={result} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    fireEvent.click(screen.getByText("亲缘三元（父·父→子）"));
    fireEvent.click(screen.getByRole("button", { name: "显示母一母二→甥一的生成关系" }));
    expect(screen.getByRole("button", { name: "金字塔盘" }).getAttribute("aria-pressed")).toBe("true");
    const selected = screen.getByRole("button", { name: "甥一 图9 溯源" });
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(selected);
    expect(screen.getByText(/亲缘三元 母一母二→甥一.*Figure1.*Figure2.*Figure9/)).toBeTruthy();
  });

  it("新起盘更新数据且保留视图，RTL 镜像树并遵循记号样式", () => {
    const view = render(<GeoMancyBoard result={result} />);
    openPyramid();
    const nodeX = () => screen.getByRole("group", { name: "地占金字塔生成树" }).querySelector('[data-node="t0"]')?.getAttribute("transform");
    const original = nodeX();
    const replaced = { ...figure(1), nameZh: "更新母一" };
    view.rerender(<GeoMancyBoard result={{ ...result, reading: {
      ...reading, motherFigures: [replaced, ...reading.motherFigures.slice(1)],
      settings: { direction: "RTL", mark_style: "lines" },
    } }} />);
    expect(screen.getByRole("button", { name: "金字塔盘" }).getAttribute("aria-pressed")).toBe("true");
    const tree = screen.getByRole("group", { name: "地占金字塔生成树" });
    expect(tree.textContent).toContain("更新母一");
    expect(nodeX()).not.toBe(original);
    expect(tree.querySelector('[data-node="t0"] rect[data-mark]')).toBeTruthy();
    expect(screen.getByText(/自右向左/)).toBeTruthy();
  });

  it("缺少生成树时不拿护盾或目录伪造；旧盘缺四线时显示实际点之路", () => {
    const view = render(<GeoMancyBoard result={{ ...result, reading: { ...reading, nieceFigures: [] } }} />);
    openPyramid();
    expect(screen.getByText(/生成树数据缺失或不完整/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "地占金字塔生成树" })).toBeNull();
    view.rerender(<GeoMancyBoard result={{ ...result, reading: { ...reading, technique: {
      via_puncti: { path: ["Figure15", "Figure13"], through: false, broken_at: "证" },
    } } }} />);
    expect(screen.getByText(/点之路断于证/)).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "火线" })).toBeNull();
    expect(screen.getByRole("group", { name: "地占金字塔生成树" }).querySelector('[data-node="rw"]')?.classList.contains("is-onpath")).toBe(true);
  });
});
