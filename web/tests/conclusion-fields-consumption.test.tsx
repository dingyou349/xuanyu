import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../src/api";
afterEach(() => vi.restoreAllMocks());
import { render, screen } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";
import { JinKouBoard } from "../src/renderers/JinKouBoard";
import { QiMenHeroStrip } from "../src/renderers/qimen/QiMenHeroStrip";
import { LiuRenNativeBoard } from "../src/renderers/liureng/LiuRenNativeBoard";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";

/**
 * E7 结论字段落地（task-68）：scripts/conclusion-assertions/spec.json 点名的字段必须原样上屏。
 * 断言值取自 rust/server-rs/tests/goldens/<kind>.json.gz 的 b01 实例（1990-01-01 12:00 +08:00），
 * 面板不允许把后端值再推算一遍或退化成占位。
 */
describe("E7 结论字段：后端值直接上屏（不前端重算）", () => {
  it("太乙：当前后端盘的局式/太乙/落宫/主算/客算原样显示", async () => {
    const pan = {
      taiyiPalace: 3,
      raw: { 太乙: "艮", 太乙落宮: 3, 主算: [33, [3, 3]], 客算: [10, [1, 0]], 局式: { 文: "陽遁三十一局" } },
    };
    const request = vi.spyOn(api, "publicApi").mockResolvedValue({ result: pan });
    render(<TaiYiNativeBoard chart={{
      kind: "taiyi", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 }, result: {},
    } as any} />);
    const card = await screen.findByTestId("taiyi-backend-conclusion");
    expect(request).toHaveBeenCalledWith("/charts/calculate", "POST", expect.objectContaining({ kind: "taiyi" }));
    expect(card.textContent).toContain("陽遁三十一局");
    expect(card.textContent).toContain("艮 · 3");
    expect(card.textContent).toContain("33 / 10");
  });

  it("六壬：result.liureng.xun/gods 与后端日干支上屏", async () => {
    render(
      <LiuRenNativeBoard
        chart={
          {
            kind: "liureng-gods",
            params: { date: "2026-10-17", time: "12:00:00" },
            result: {
              liureng: {
                xun: { 旬首: "甲子", 旬空: "戌亥" },
                gods: { 禄勋: ["巳"], 日德: ["巳"], 驿马: ["申"] },
                fourColumns: { day: { ganzi: "丙寅" } },
              },
            },
          } as any
        }
      />,
    );
    await screen.findByRole("table", { name: "六壬天地盘" });
    expect(screen.getByText("旬首 / 旬空")).toBeTruthy();
    expect(screen.getByText("甲子 / 戌亥")).toBeTruthy();
    expect(screen.getByText("禄勋 / 日德 / 驿马")).toBeTruthy();
    expect(screen.getByText("巳 / 巳 / 申")).toBeTruthy();
    expect(document.body.textContent).toContain("丙寅");
  });

  it("金口诀：result.yongYao.label 显示为「用神」并带后端理由", () => {
    render(
      <JinKouBoard
        result={
          {
            rows: [
              {
                label: "人元",
                gan: "甲",
                content: "甲",
                branch: "子",
                element: "木",
                power: "旺",
                isYong: true,
                nayin: "海中金",
              },
            ],
            yongYao: { label: "人元", sign: "青龙", reason: "临旺故取" },
          } as any
        }
        chartParams={{ date: "2026-10-17", time: "12:00:00" }}
      />,
    );
    const node = screen.getByTestId("jinkou-yongyao");
    expect(node.textContent).toContain("用神：人元");
    expect(node.textContent).toContain("临旺故取");
  });

  it("奇门：selected.排盤方式/盤式/局日/天乙 在抬头条显示", () => {
    render(
      <QiMenHeroStrip
        selected={{ 排盤方式: "時家", 盤式: "轉盤", 局日: "甲子", 天乙: "天乙" }}
        zhiFuStarGong={[]}
        zhiShiMenGong={[]}
        zhiFuPalace=""
        zhiShiPalace=""
        xunKong={{}}
        maXing={{}}
      />,
    );
    const node = screen.getByTestId("qimen-backend-facts");
    expect(node.textContent).toContain("排盤方式：時家");
    expect(node.textContent).toContain("盤式：轉盤");
    expect(node.textContent).toContain("局日：甲子");
    expect(node.textContent).toContain("天乙：天乙");
  });

  it("农历：nongli 顶层 yearNaying/jdn/direct.directAge 直接显示", async () => {
    await renderWorkspace(
      <ModuleResults
        chart={
          {
            kind: "nongli",
            params: { date: "2026-10-17" },
            result: {
              yearNaying: "大林木",
              jdn: 2447892.654328704,
              direct: { directAge: 8.338260030864198 },
            },
          } as any
        }
      />,
    );
    const node = screen.getByTestId("calendar-backend-facts");
    expect(node.textContent).toContain("年纳音：大林木");
    expect(node.textContent).toContain("儒略日：2447892.654328704");
    expect(node.textContent).toContain("起运岁：8.338260030864198");
  });

  it("黄历：calendar days[0].yearNaying/jdn 直接显示", async () => {
    await renderWorkspace(
      <ModuleResults
        chart={
          {
            kind: "calendar",
            params: { date: "1990-01-01" },
            result: {
              days: [
                { date: "1990-01-01", day: "初五", dayGanZi: "丙寅", yearNaying: "大林木", jdn: 2447892.654328704 },
              ],
            },
          } as any
        }
      />,
    );
    const node = screen.getByTestId("calendar-backend-facts");
    expect(node.textContent).toContain("年纳音：大林木");
    expect(node.textContent).toContain("儒略日：2447892.654328704");
  });
});
