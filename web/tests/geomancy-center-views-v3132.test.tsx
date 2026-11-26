import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

const figure = (nameZh: string, nameEn: string) => ({ nameZh, nameEn, dots: [0, 0, 1, 1] });
const figures16 = Array.from({ length: 16 }, (_, i) => figure(`护盾${i + 1}`, `Shield ${i + 1}`));
const houses = Array.from({ length: 12 }, (_, i) => ({
  house: i + 1,
  sign: i === 0 ? "Aquarius" : "Pisces",
  signZh: i === 0 ? "水瓶" : "双鱼",
  figure: figure(`宫图${i + 1}`, `House ${i + 1}`),
  roles: i === 0 ? ["querent"] : i === 6 ? ["quesited"] : [],
}));
const reading = {
  seed: 19900101,
  figures16,
  houses: [...houses].reverse(),
  ascendantSignZh: "水瓶",
  settings: { direction: "LTR", house_projection: "astro_from_chart" },
  planetPlacement: { Sun: [1, 4], Moon: [1], Jupiter: [] },
  technique: { greek_points: { fortune_house: 4, spirit_house: 8 } },
};
const result = { reading, figures: [figure("目录", "Catalog")] };

afterEach(cleanup);

describe("地占十二宫盘", () => {
  it("从当前盘宫位绘制，按宫号而非数组顺序展示，不因切换盘式重新起卦", () => {
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard result={result} onRecalculate={recalculate} />);
    const switcher = screen.getByRole("group", { name: "地占盘式" });
    expect(within(switcher).getByRole("button", { name: "护盾方盘" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(switcher).getByRole("button", { name: "十二宫盘" }));
    expect(screen.getByRole("img", { name: "地占十二宫盘" })).toBeTruthy();
    const table = screen.getByRole("table", { name: "地占十二宫盘数据" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[1].textContent).toContain("第 1 宫");
    expect(rows[1].textContent).toContain("水瓶");
    expect(rows[1].textContent).toContain("宫图1");
    expect(rows[1].textContent).toContain("太阳、太阴");
    expect(rows[4].textContent).toContain("福点");
    expect(rows[8].textContent).toContain("灵点");
    expect(table.textContent).not.toContain("目录");
    const updated = { ...result, reading: { ...reading, houses: houses.map((house) => house.house === 1
      ? { ...house, figure: figure("新宫图", "New figure") } : house) } };
    view.rerender(<GeoMancyBoard result={updated} onRecalculate={recalculate} />);
    expect(within(screen.getByRole("table", { name: "地占十二宫盘数据" })).getByText("新宫图")).toBeTruthy();
    expect(within(switcher).getByRole("button", { name: "十二宫盘" }).getAttribute("aria-pressed")).toBe("true");
    expect(recalculate).not.toHaveBeenCalled();
  });

  it("RTL 镜像宫序，顺铺模式不画落星", () => {
    const view = render(<GeoMancyBoard result={result} />);
    fireEvent.click(screen.getByRole("button", { name: "十二宫盘" }));
    const firstHouseY = () => Number(screen.getByRole("img", { name: "地占十二宫盘" })
      .querySelector('[data-house="1"] [data-label="house-number"]')?.getAttribute("y"));
    expect(firstHouseY()).toBeGreaterThan(300);
    view.rerender(<GeoMancyBoard result={{ ...result, reading: { ...reading, settings: { direction: "RTL", house_projection: "sequential" } } }} />);
    expect(firstHouseY()).toBeLessThan(300);
    const row = within(screen.getByRole("table", { name: "地占十二宫盘数据" })).getAllByRole("row")[1];
    expect(row.textContent).not.toContain("太阳");
    expect(row.textContent).not.toContain("太阴");
  });

  it("缺少十二个有效宫位时明确未取数，并可返回护盾", () => {
    render(<GeoMancyBoard result={{ ...result, reading: { ...reading, houses: [...houses.slice(0, 11), houses[0]] } }} />);
    fireEvent.click(screen.getByRole("button", { name: "十二宫盘" }));
    expect(screen.getByText(/十二宫数据缺失或不完整/)).toBeTruthy();
    expect(screen.queryByRole("img", { name: "地占十二宫盘" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "护盾方盘" }));
    expect(screen.getByRole("heading", { name: /护盾方盘/ })).toBeTruthy();
  });
});
