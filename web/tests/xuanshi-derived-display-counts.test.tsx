import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { readFileSync } from "node:fs";
import { getMapData } from "../src/xuanshi/dataService";
import XuanShiMap from "../src/xuanshi/XuanShiMap";
import XuanShiCelestial from "../src/xuanshi/XuanShiCelestial";

/**
 * 展示文案里的「全库规模」数字必须来自真实库，不得写死：
 *  · 地图副题的城市数取自全量点数（48），朝代筛选时不随筛后列表变；
 *  · 星象大典导语「N 条天象实录」= 汇总 sm.total（27,196），不得写死字面量。
 */
describe("展示计数取自真实库（不写死字面量）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });

  it("getMapData 返回全量点数 all_total（= 真实库 48），与筛选后的 total 区分", async () => {
    const all = await getMapData();
    expect(all.all_total).toBe(48);
    expect(all.total).toBe(48);
    const tang = await getMapData("唐");
    expect(tang.all_total).toBe(48); // 全量口径不随筛选变
    expect(tang.points.length).toBeLessThanOrEqual(48);
    expect(tang.points.every((p) => (p.count ?? 0) > 0)).toBe(true);
  });

  it("地图副题的城市总数取自完整数据", async () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiMap.tsx"), "utf8");
    expect(src.includes("48 座城市")).toBe(false);
    render(<XuanShiMap />);
    await waitFor(() => {
      expect(
        screen.getByText("按朝代查看史料地点 · 48 座城市"),
      ).toBeInTheDocument();
    });
  });

  it("星象大典导语「27,196 条天象实录」为派生值（源码无写死字面量）", async () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiCelestial.tsx"), "utf8");
    expect(src.includes("27,196")).toBe(false);
    render(<XuanShiCelestial />);
    await waitFor(
      () => {
        expect(screen.getByText(/收录历代正史天文志 27,196 条天象实录/)).toBeInTheDocument();
      },
      { timeout: 6000 },
    );
  });
});
