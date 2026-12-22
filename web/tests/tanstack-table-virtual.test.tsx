import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VirtualListViewport } from "../src/components/shared/dataTable/VirtualListViewport";
import { PdTableView } from "../src/direction/components/PdTableView";
import type { PdEventRow } from "../src/direction/primaryDirectionEngine";
import { ProfileBirthTableView } from "../src/pages/profile/ProfileBirthTableView";
import type { UserProfile } from "../src/profile/profileManager";

function makePdRow(overrides: Partial<PdEventRow> & { seq: number }): PdEventRow {
  return {
    seq: overrides.seq,
    degree: overrides.degree ?? overrides.seq * 1.5,
    isConverse: overrides.isConverse ?? false,
    dcText: overrides.dcText ?? "顺",
    age: overrides.age ?? `${20 + overrides.seq}.0`,
    ageNum: overrides.ageNum ?? 20 + overrides.seq,
    promittorId: overrides.promittorId ?? "Sun",
    promittorText: overrides.promittorText ?? "太阳",
    promittorGlyph: overrides.promittorGlyph ?? "☉",
    aspectGlyph: overrides.aspectGlyph ?? "☌",
    aspectHand: overrides.aspectHand ?? "exact",
    significatorId: overrides.significatorId ?? "MC",
    significatorText: overrides.significatorText ?? "中天",
    significatorGlyph: overrides.significatorGlyph ?? "MC",
    date: overrides.date ?? `202${overrides.seq}-01-15`,
    orbRange: overrides.orbRange ?? "2020-10 ~ 2021-04",
    pole: overrides.pole ?? "30.2°",
    category: overrides.category ?? "promissor",
    lensCoords: overrides.lensCoords ?? null,
  };
}

describe("TanStack Table v9 & TanStack Virtual v3", () => {
  it("supports TanStack Table v9 column visibility and sorting in PdTableView", () => {
    const rows: PdEventRow[] = [
      makePdRow({ seq: 1, degree: 12.4, age: "18.5", ageNum: 18.5, date: "2008-06-01" }),
      makePdRow({ seq: 2, degree: 35.1, age: "42.0", ageNum: 42.0, date: "2032-01-10" }),
      makePdRow({ seq: 3, degree: 24.0, age: "28.2", ageNum: 28.2, date: "2018-03-20" }),
    ];
    const onSelect = vi.fn();

    const { rerender } = render(
      <PdTableView
        mobileViewMode="table"
        visibleCols={["dc", "age", "orb"]}
        pagedRows={rows}
        loading={false}
        nearestCurrentSeq={3}
        onSelect={onSelect}
        setActiveLens={vi.fn()}
      />,
    );

    // Pole column is hidden by columnVisibility; age and orb are visible
    expect(screen.queryByText("极点")).toBeNull();
    expect(screen.getByText("年龄")).toBeInTheDocument();
    expect(screen.getByText("近今")).toBeInTheDocument();

    // Clicking Arc header sorts rows by degree via TanStack Table v9 sortedRowModel
    const arcSortButton = screen.getByRole("button", { name: "Arc" });
    fireEvent.click(arcSortButton);
    const bodyRowsDesc = screen.getAllByRole("row").slice(1);
    const firstSortDates = bodyRowsDesc.map((r) => within(r).getByText(/^\d{4}-\d{2}-\d{2}$/).textContent);
    expect(firstSortDates).toEqual(["2008-06-01", "2018-03-20", "2032-01-10"]);

    // Clicking again reverses to descending
    fireEvent.click(arcSortButton);
    const bodyRowsReversed = screen.getAllByRole("row").slice(1);
    const reversedDates = bodyRowsReversed.map((r) => within(r).getByText(/^\d{4}-\d{2}-\d{2}$/).textContent);
    expect(reversedDates).toEqual(["2032-01-10", "2018-03-20", "2008-06-01"]);

    // Enabling pole column dynamically updates column visibility
    rerender(
      <PdTableView
        mobileViewMode="table"
        visibleCols={["dc", "age", "orb", "pole"]}
        pagedRows={rows}
        loading={false}
        onSelect={onSelect}
        setActiveLens={vi.fn()}
      />,
    );
    expect(screen.getByText("极点")).toBeInTheDocument();
  });

  it("supports TanStack Table v9 sorting and selection in ProfileBirthTableView", () => {
    const profiles: UserProfile[] = [
      {
        id: "p-b",
        name: "张乙",
        gender: "female",
        date: "1995-05-12",
        time: "09:30:00",
        zone: "+08:00",
        latitude: 31.23,
        longitude: 121.47,
        cityName: "上海",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
      {
        id: "p-a",
        name: "李甲",
        gender: "male",
        date: "1988-01-02",
        time: "14:00:00",
        zone: "+08:00",
        latitude: 30.27,
        longitude: 120.15,
        cityName: "杭州",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ];
    const onToggleSelect = vi.fn();

    render(
      <ProfileBirthTableView
        profiles={profiles}
        totalCount={2}
        activeId="p-a"
        selectedIds={["p-a"]}
        previewMap={new Map()}
        onToggleSelect={onToggleSelect}
        onEdit={vi.fn()}
        onUseForChart={vi.fn()}
        onRequestDelete={vi.fn()}
      />,
    );

    // Sort by birth date ascending
    fireEvent.click(screen.getByRole("button", { name: "出生时刻与地点" }));
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("李甲");
    expect(rows[1]).toHaveTextContent("张乙");

    // Toggle checkbox
    fireEvent.click(screen.getByRole("checkbox", { name: "选择档案 张乙" }));
    expect(onToggleSelect).toHaveBeenCalledWith("p-b");
  });

  it("virtualizes 2,000 items to a small DOM window via VirtualListViewport", () => {
    const items = Array.from({ length: 2000 }, (_, i) => ({ id: `ev-${i}`, label: `史事 #${i}` }));
    const { container } = render(
      <VirtualListViewport
        items={items}
        getItemKey={(item) => item.id}
        estimateSize={48}
        overscan={4}
        forceVirtual
        ariaLabel="万级史事列表"
        renderItem={(item) => <div data-testid="v-item">{item.label}</div>}
      />,
    );

    expect(container.querySelector('[data-virtualized="true"]')).toBeTruthy();
    const mounted = screen.getAllByTestId("v-item");
    expect(mounted.length).toBeGreaterThan(5);
    expect(mounted.length).toBeLessThan(40);
  });
});
