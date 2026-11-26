import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";

const KEY = "horosa.geomancy.settings.v1";
const figure = {
  nameZh: "白", nameEn: "Albus", displayName: "Bayad", dots: [0, 0, 1, 0], points: 7,
  tone: "good", toneBook: "weak_good", qualityBook: "stable", kabbalah: ["Hod"], unicode: "1CEE2",
  meanings: { 爱情: "纯洁、渐进", 财富: "稳健小利", 事业: "利谋划", 健康: "康复", tone_detail: "弱吉" },
  vedic: { graha_zh: "水曜", graha_sanskrit: "Budha", rashi: "Karka" },
  isPalindrome: false, activeElements: { count: 1, zh: ["水"] }, number: { value: 7, system: "points" },
  directionCompass: "西", oppositeOf: "Rubeus", reverseOf: "Rubeus", inverseOf: "Puer", converseOf: "Puella", rotateOf: "Tristitia",
  nameArabic: "Bayad", nameArabicScript: "بياض", nameGreek: "Leukón", nameHebrew: "Lavan", nameYoruba: "Oturupon", odu: { name: "Oturupọn Meji" },
};
const result = {
  figures: [figure, { nameZh: "无码位", nameEn: "Missing" }],
  reading: { seed: 42, readingScope: "L3", figures16: Array.from({ length: 16 }, () => figure),
    settings: { reconciler: true, direction: "LTR" },
    technique: { shield_triangles: [
      { index: 2, base: [{ figure: "Albus" }, { figure: "Albus" }], apex: { figure: "Albus" } },
      { index: 4, base: [{ figure: "Albus" }, { figure: "Albus" }], apex: { figure: "Albus" } },
    ] },
  },
};
const chart = { params: { options: { seed: 42 } }, result };

afterEach(() => { cleanup(); localStorage.removeItem(KEY); });

describe("地占参考资料与显示偏好", () => {
  it("目录显示返回的传本资料；码位开关只改变显示并跨重新打开保留", () => {
    const recalculate = vi.fn();
    localStorage.setItem(KEY, JSON.stringify({ v: 1, values: { tradition: "arabic_raml", granular: { direction: "RTL" } } }));
    const view = render(<GeoMancyBoard chart={chart} result={result} onRecalculate={recalculate} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "十六图形" }));
    expect(within(info).getByText(/传弱吉/)).toBeTruthy();
    expect(within(info).getByText(/稳·慢·长.*奇数卦.*Hod/)).toBeTruthy();
    expect(within(info).getByText(/爱情纯洁、渐进.*财稳健小利.*业利谋划/)).toBeTruthy();
    expect(within(info).getByText(/水曜\(Budha\).*Karka/)).toBeTruthy();
    expect(within(info).getByText(/在场:水/)).toBeTruthy();
    expect(within(info).getByText(/图数7\(点数\).*方位西/)).toBeTruthy();
    expect(within(info).getByText(/对:Rubeus.*减:Tristitia/)).toBeTruthy();
    expect(within(info).getByText(/阿:Bayad.*希:Leukón.*主形:Oturupọn Meji/)).toBeTruthy();
    fireEvent.click(within(info).getByText("十域全表"));
    expect(within(info).getByText("健康：康复")).toBeTruthy();
    expect(within(info).getByText("吉凶：弱吉")).toBeTruthy();
    expect(within(info).queryByText("1CEE2")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /并显 Unicode 码位/ }));
    expect(within(info).getByText("1CEE2")).toBeTruthy();
    expect(recalculate).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ v: 1, values: { tradition: "arabic_raml", granular: { direction: "RTL" }, showUnicodeGlyph: true } });
    view.unmount();
    render(<GeoMancyBoard chart={chart} result={result} onRecalculate={recalculate} />);
    expect(screen.getByRole("checkbox", { name: /并显 Unicode 码位/ })).toBeChecked();
    fireEvent.click(screen.getByRole("tab", { name: "十六图形" }));
    expect(screen.getByText("1CEE2")).toBeTruthy();
  });

  it("三角显示所选传本、按返回的三角序号取义并保存，不重算", async () => {
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={chart} result={result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    expect(screen.getByText("事件目前情况,或对象状态")).toBeTruthy();
    expect(screen.getByText("事主生命中他人的互动、相互作用,或问题中其他人的状态")).toBeTruthy();
    const recent = screen.getByRole("radio", { name: "近代传本", checked: true });
    recent.focus(); fireEvent.keyDown(recent, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("radio", { name: "弗卢德古本", checked: true })).toHaveFocus());
    expect(screen.getByText("事主未来的自我状况和条件状况")).toBeTruthy();
    expect(screen.getByText("环境或对象未来的发展状况")).toBeTruthy();
    expect(screen.queryByText("事件目前情况,或对象状态")).toBeNull();
    expect(recalculate).not.toHaveBeenCalled();
    view.unmount();
    render(<GeoMancyBoard chart={chart} result={result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    expect(screen.getByRole("radio", { name: "弗卢德古本", checked: true })).toBeInTheDocument();
    expect(screen.getByText("事主未来的自我状况和条件状况")).toBeTruthy();
  });

  it("损坏的设置回到默认值，切换时保留原文且仍可在本次使用", () => {
    localStorage.setItem(KEY, "{broken");
    render(<GeoMancyBoard chart={chart} result={result} onRecalculate={vi.fn()} />);
    const checkbox = screen.getByRole("checkbox", { name: /并显 Unicode 码位/ });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(localStorage.getItem(KEY)).toBe("{broken");
  });
});
