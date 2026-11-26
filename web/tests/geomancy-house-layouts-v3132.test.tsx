import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

const fig = (nameZh: string, nameEn: string) => ({ nameZh, nameEn, displayName: nameEn, dots: [1, 0, 1, 0] });
const shield = Array.from({ length: 16 }, (_, i) => fig(`盾${i + 1}`, `Shield ${i + 1}`));
const houses = Array.from({ length: 12 }, (_, i) => ({
  house: i + 1, nameZh: `事项${i + 1}`, sign: i === 0 ? "Aquarius" : "Pisces", signZh: i === 0 ? "水瓶" : "双鱼",
  figure: fig(`宫图${i + 1}`, `House ${i + 1}`), roles: i === 0 ? ["querent", "quesited"] : [],
}));
const reading = {
  figures16: shield, houses: [...houses].reverse(), settings: { direction: "LTR", house_projection: "astro_from_chart" },
  planetPlacement: { Sun: [1, 4], Moon: [1] }, technique: { greek_points: { fortune_house: 4, spirit_house: 8 } },
  ascendantSignZh: "水瓶", leftWitness: fig("左证甲", "Left"), rightWitness: fig("右证乙", "Right"),
  judge: fig("判官丙", "Judge"), reconciler: fig("调和丁", "Reconciler"),
};
const result = { reading, figures: [fig("目录图", "Catalog")] };
const press = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "地占盘式" })).getByRole("button", { name }));

afterEach(cleanup);

describe("地占其他十二宫盘式", () => {
  it("方形宫盘按当前宫位排列，显示中心摘要、双重指示、落星与福灵点", () => {
    const recalculate = vi.fn();
    render(<GeoMancyBoard result={result} onRecalculate={recalculate} />);
    expect(screen.getByText(/本式非十二宫盘.*不呈现落星/)).toBeTruthy();
    press("方形宫盘");
    expect(screen.queryByText(/本式非十二宫盘.*不呈现落星/)).toBeNull();
    const square = screen.getByRole("group", { name: "地占方形宫盘" });
    const one = square.querySelector<HTMLElement>('[data-house="1"]')!;
    const twelve = square.querySelector<HTMLElement>('[data-house="12"]')!;
    expect(one.style.gridRow).toBe("2"); expect(one.style.gridColumn).toBe("1");
    expect(twelve.style.gridRow).toBe("1"); expect(twelve.style.gridColumn).toBe("1");
    expect(one.textContent).toContain("House 1");
    expect(one.textContent).toContain("问者"); expect(one.textContent).toContain("所问");
    expect(square.querySelector('[data-role="judge"]')?.textContent).toContain("Judge");
    expect(square.querySelector('[data-role="reconciler"]')?.textContent).toContain("Reconciler");
    expect(square.textContent).not.toContain("目录图");
    const rows = within(screen.getByRole("table", { name: "地占方形宫盘数据" })).getAllByRole("row");
    expect(rows).toHaveLength(13); expect(rows[1].textContent).toContain("太阳、太阴");
    expect(rows[1].textContent).toContain("House 1");
    expect(rows[4].textContent).toContain("福点"); expect(rows[8].textContent).toContain("灵点");
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("北印度式与中世纪式显示各自宫位几何，并使用同一实际落星和点位", () => {
    const view = render(<GeoMancyBoard result={result} />);
    press("北印度式");
    let north = screen.getByRole("group", { name: "地占北印度式方盘" });
    expect(north.querySelector('polygon[data-house="1"]')?.getAttribute("points")).toBe("50,0 75,25 50,50 25,25");
    expect(within(screen.getByRole("table", { name: "地占北印度式方盘数据" })).getAllByRole("row")[1].textContent).toContain("太阳、太阴");
    press("中世纪盘");
    let medieval = screen.getByRole("group", { name: "地占中世纪方盘" });
    expect(medieval.querySelector('polygon[data-house="1"]')?.getAttribute("points")).toBe("0,50 25,25 25,75");
    expect(medieval.querySelector('[data-role="judge"]')?.textContent).toContain("Judge");
    expect(within(screen.getByRole("table", { name: "地占中世纪方盘数据" })).getAllByRole("row")[8].textContent).toContain("灵点");
    view.rerender(<GeoMancyBoard result={{ ...result, reading: { ...reading, settings: { direction: "RTL", house_projection: "sequential" } } }} />);
    medieval = screen.getByRole("group", { name: "地占中世纪方盘" });
    expect(medieval.querySelector('polygon[data-house="1"]')?.getAttribute("points")).toBe("100,50 75,25 75,75");
    const first = within(screen.getByRole("table", { name: "地占中世纪方盘数据" })).getAllByRole("row")[1];
    expect(first.textContent).not.toContain("太阳"); expect(first.textContent).not.toContain("太阴");
    press("北印度式"); north = screen.getByRole("group", { name: "地占北印度式方盘" });
    expect(north.querySelector('polygon[data-house="1"]')?.getAttribute("points")).toBe("50,0 25,25 50,50 75,25");
    press("方形宫盘");
    const square = screen.getByRole("group", { name: "地占方形宫盘" });
    expect(square.querySelector<HTMLElement>('[data-house="1"]')?.style.gridColumn).toBe("4");
    expect(square.querySelector('[data-center-slot="top-left"]')?.getAttribute("data-role")).toBe("rightWitness");
  });

  it("宫位缺失或重复时不以目录补造，各盘式均可安全返回", () => {
    render(<GeoMancyBoard result={{ ...result, reading: { ...reading, houses: [...houses.slice(0, 11), houses[0]] } }} />);
    for (const mode of ["方形宫盘", "北印度式", "中世纪盘"]) {
      press(mode);
      expect(screen.getByText(/十二宫数据缺失或不完整/)).toBeTruthy();
    }
    press("护盾方盘");
    expect(screen.getByRole("heading", { name: /护盾方盘/ })).toBeTruthy();
  });
});
