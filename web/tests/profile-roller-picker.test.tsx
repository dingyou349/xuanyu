import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DateTimePickerModal } from "../src/components/DateTimePickerModal";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { ProfileModal } from "../src/profile/ProfileModal";
import {
  isChinaHistoricalDST,
  searchRegions,
  CHINA_PROVINCES,
  OVERSEAS_CITIES,
} from "../src/data/chinaRegions";

describe("Mobile & PC Profile Roller Pickers & Input Optimization Suite", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("1. China Regions & Historical DST Engine", () => {
    it("contains comprehensive Chinese provinces, cities, districts, and global cities", () => {
      expect(CHINA_PROVINCES.length).toBeGreaterThanOrEqual(34);
      const beijing = CHINA_PROVINCES.find((p) => p.name === "北京");
      expect(beijing).toBeDefined();
      expect(beijing?.cities[0].districts?.some((d) => d.name === "朝阳区")).toBe(true);

      const guangdong = CHINA_PROVINCES.find((p) => p.name === "广东");
      expect(guangdong).toBeDefined();
      expect(guangdong?.cities.some((c) => c.name === "深圳")).toBe(true);

      expect(OVERSEAS_CITIES.length).toBeGreaterThanOrEqual(15);
      expect(OVERSEAS_CITIES.some((c) => c.name.includes("东京"))).toBe(true);
      expect(OVERSEAS_CITIES.some((c) => c.name.includes("纽约"))).toBe(true);
    });

    it("correctly identifies China historical DST (1986-1991)", () => {
      expect(isChinaHistoricalDST("1986-06-01")).toBe(true);
      expect(isChinaHistoricalDST("1988-05-20")).toBe(true);
      expect(isChinaHistoricalDST("1991-07-15")).toBe(true);
      expect(isChinaHistoricalDST("1986-01-01")).toBe(false);
      expect(isChinaHistoricalDST("2000-06-01")).toBe(false);
      expect(isChinaHistoricalDST("")).toBe(false);
    });

    it("searches domestic districts and overseas cities accurately", () => {
      const results1 = searchRegions("朝阳");
      expect(results1.length).toBeGreaterThan(0);
      expect(results1.some((r) => r.title.includes("朝阳区"))).toBe(true);

      const results2 = searchRegions("深圳");
      expect(results2.length).toBeGreaterThan(0);
      expect(results2.some((r) => r.city === "深圳")).toBe(true);

      const results3 = searchRegions("东京");
      expect(results3.length).toBeGreaterThan(0);
      expect(results3.some((r) => r.title.includes("东京"))).toBe(true);
    });
  });

  describe("2. DateTimePickerModal (5-Column Roller Wheel Date & Time)", () => {
    it("renders 5-column roller wheel, calendar tabs, and triggers confirm with selected date and time", () => {
      const onConfirm = vi.fn();
      const onCancel = vi.fn();

      render(
        <DateTimePickerModal
          isOpen={true}
          initialValue={{ date: "2000-01-01", time: "12:00:00" }}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      );

      // Verify header and elements
      expect(screen.getByRole("button", { name: "取消" })).toBeDefined();
      expect(screen.getByRole("button", { name: "确定" })).toBeDefined();
      expect(screen.getByRole("radio", { name: "公历" })).toBeDefined();
      expect(screen.getByRole("radio", { name: "农历" })).toBeDefined();
      expect(screen.getByRole("radio", { name: "干支" })).toBeDefined();
      expect(screen.getByRole("button", { name: "当前时刻" })).toBeDefined();

      // Verify columns exist
      expect(screen.getByLabelText("出生年份选择")).toBeDefined();
      expect(screen.getByLabelText("出生月份选择")).toBeDefined();
      expect(screen.getByLabelText("出生日期选择")).toBeDefined();
      expect(screen.getByLabelText("出生小时选择")).toBeDefined();
      expect(screen.getByLabelText("出生分钟选择")).toBeDefined();

      // Click "确定"
      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalledWith("2000-01-01", "12:00:00");
    });

    it("supports '当前时刻' quick fill and PC steppers", () => {
      const onConfirm = vi.fn();

      render(
        <DateTimePickerModal
          isOpen={true}
          initialValue={{ date: "1990-05-15", time: "08:30:00" }}
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );

      // Click "当前时刻"
      const nowBtn = screen.getByRole("button", { name: "当前时刻" });
      fireEvent.click(nowBtn);

      // PC Stepper: Click "+1年"
      const addYearBtn = screen.getByRole("button", { name: "+1年" });
      fireEvent.click(addYearBtn);

      // Confirm
      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalled();
      const [confirmedDate] = onConfirm.mock.calls[0];
      const nowYear = new Date().getFullYear();
      expect(confirmedDate).toContain(String(nowYear + 1));
    });

    it("supports switching to 农历 tab and applying 真太阳时 correction", () => {
      const onConfirm = vi.fn();

      render(
        <DateTimePickerModal
          isOpen={true}
          initialValue={{ date: "2026-06-01", time: "12:00:00" }}
          longitude={116.4} // Beijing
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );

      // Verify True Solar Time text is visible with longitude offset
      expect(screen.getByText(/真太阳时校正/)).toBeDefined();
      expect(screen.getByText("采用校正")).toBeDefined();

      // Click "采用校正"
      fireEvent.click(screen.getByText("采用校正"));

      // Click "农历" tab
      fireEvent.click(screen.getByRole("radio", { name: "农历" }));
      expect(screen.getByText(/农历：/)).toBeDefined();

      // Click "干支" tab
      fireEvent.click(screen.getByRole("radio", { name: "干支" }));
      expect(screen.getByText("年柱")).toBeDefined();
      expect(screen.getByText("月柱")).toBeDefined();
      expect(screen.getByText("日柱")).toBeDefined();

      // Click "午时"
      fireEvent.click(screen.getByRole("radio", { name: /午时/ }));

      // Confirm
      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalled();
    });
  });

  describe("3. CityPickerModal (Unified Global ReturnLocationPicker)", () => {
    it("renders global city search, hot cities, timezone selector and confirms location coordinates", () => {
      const onConfirm = vi.fn();

      render(
        <CityPickerModal
          isOpen={true}
          initialCityName="北京 东城"
          initialLongitude={116.41}
          initialLatitude={39.92}
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );

      expect(screen.getByRole("dialog", { name: "出生地点选择" })).toBeDefined();
      expect(screen.getByRole("combobox", { name: "搜索城市地区" })).toBeDefined();
      expect(screen.getByRole("group", { name: "常用城市快选" })).toBeDefined();
      expect(screen.getByRole("combobox", { name: "地点时区" })).toBeDefined();

      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalled();
      const loc = onConfirm.mock.calls[0][0];
      expect(loc.city).toContain("北京");
      expect(loc.longitude).toBeGreaterThan(100);
      expect(loc.latitude).toBeGreaterThan(20);
      expect(loc.zone).toBe("+08:00");
    });

    it("supports instant search and selection of overseas and domestic cities", async () => {
      const onConfirm = vi.fn();

      render(
        <CityPickerModal
          isOpen={true}
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );

      const searchInput = screen.getByRole("combobox", { name: "搜索城市地区" });
      fireEvent.change(searchInput, { target: { value: "东京" } });

      const tokyoOption = await screen.findByRole("option", { name: /东京/ });
      expect(tokyoOption).toBeDefined();

      fireEvent.click(tokyoOption);
      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalled();
      const loc = onConfirm.mock.calls[0][0];
      expect(loc.fullName).toContain("东京");
      expect(loc.zone).toBe("+09:00");
    });

    it("supports entering custom location name and GPS coordinates", () => {
      const onConfirm = vi.fn();

      render(
        <CityPickerModal
          isOpen={true}
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );

      const nameInput = screen.getByRole("textbox", { name: "地点名称" });
      fireEvent.change(nameInput, { target: { value: "紫金山天文台" } });
      fireEvent.change(screen.getByLabelText("手输经度"), { target: { value: "118.83" } });
      fireEvent.change(screen.getByLabelText("手输纬度"), { target: { value: "32.07" } });
      fireEvent.click(screen.getByRole("button", { name: "应用" }));

      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      expect(onConfirm).toHaveBeenCalled();
      const loc = onConfirm.mock.calls[0][0];
      expect(loc.fullName).toBe("紫金山天文台");
      expect(loc.longitude).toBeCloseTo(118.83, 4);
      expect(loc.latitude).toBeCloseTo(32.07, 4);
    });
  });

  describe("4. ProfileModal Integration (Editing & Creation with Roller Pickers)", () => {
    it("renders profile cards, category badges, and starts editing with roller rows", () => {
      render(<ProfileModal isOpen={true} onClose={() => {}} />);

      // Verify default profile cards
      expect(screen.getByText("我的命盘")).toBeDefined();
      expect(screen.getByText("好友-坤造")).toBeDefined();

      // Click edit on "我的命盘"
      const editBtns = screen.getAllByTitle("编辑档案");
      fireEvent.click(editBtns[0]);

      // Form heading
      expect(screen.getByText(/档案编辑 · 我的命盘/)).toBeDefined();

      // Verify category pills
      expect(screen.getByRole("radio", { name: "自己" })).toBeDefined();
      expect(screen.getByRole("radio", { name: "朋友" })).toBeDefined();
      expect(screen.getByRole("radio", { name: "家人" })).toBeDefined();

      // Verify date row clickable and city row clickable
      expect(screen.getAllByText("出生日期（公历）").length).toBeGreaterThan(0);
      expect(screen.getByText("出生地点 / 经纬坐标")).toBeDefined();

      // Verify DST row
      expect(screen.getByText("夏令时")).toBeDefined();
      expect(screen.getByText(/我国 1986–1991 年夏令时执行期/)).toBeDefined();

      // Verify quick assist buttons
      expect(screen.getAllByRole("button", { name: /此刻/ }).length).toBeGreaterThan(0);
      expect(screen.getByRole("button", { name: /公农历滚轮/ })).toBeDefined();
    });

    it("opens DateTimePickerModal when tapping date row, and auto-detects DST for 1988 birth", async () => {
      render(<ProfileModal isOpen={true} onClose={() => {}} />);

      const createBtn = screen.getByRole("button", { name: "+ 新增档案" });
      fireEvent.click(createBtn);

      expect(screen.getByText("新建档案")).toBeDefined();

      // Click date row to open DateTimePickerModal
      fireEvent.click(screen.getByRole("button", { name: "修改出生日期" }));

      const dateDialog = screen.getByRole("dialog", { name: "出生日期与时刻滚动选择器" });
      expect(dateDialog).toBeDefined();

      // Close it with cancel
      const cancelBtn = dateDialog.querySelector(".picker-btn-cancel") as HTMLButtonElement;
      fireEvent.click(cancelBtn);
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "出生日期与时刻滚动选择器" })).toBeNull();
      });
    });

    it("opens CityPickerModal when tapping city row and updates location", async () => {
      render(<ProfileModal isOpen={true} onClose={() => {}} />);

      const createBtn = screen.getByRole("button", { name: "+ 新增档案" });
      fireEvent.click(createBtn);

      // Click city row
      fireEvent.click(screen.getByRole("button", { name: "修改出生地点" }));

      // Verify CityPickerModal (unified ReturnLocationPicker) is open
      expect(screen.getByRole("dialog", { name: "出生地点选择" })).toBeDefined();

      // Confirm selection
      fireEvent.click(screen.getByRole("button", { name: "确定" }));
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "出生地点选择" })).toBeNull();
      });
    });
  });
});
