import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { LiuYaoBoard, type YaoLine } from "../src/renderers/LiuYaoBoard";

const YAOS: YaoLine[] = [
  { pos: 1, name: "初爻", yin: false, sixGod: "青龙", sixKin: "父母", branch: "子水", element: "水", shiYing: "" },
  { pos: 2, name: "二爻", yin: false, sixGod: "朱雀", sixKin: "官鬼", branch: "寅木", element: "木", shiYing: "世" },
  { pos: 3, name: "三爻", yin: false, sixGod: "勾陈", sixKin: "子孙", branch: "辰土", element: "土", shiYing: "" },
  { pos: 4, name: "四爻", yin: true, moving: true, movingSymbol: "✕", sixGod: "螣蛇", sixKin: "兄弟", branch: "午火", element: "火", shiYing: "" },
  { pos: 5, name: "五爻", yin: true, sixGod: "白虎", sixKin: "妻财", branch: "申金", element: "金", shiYing: "应" },
  { pos: 6, name: "上爻", yin: false, sixGod: "玄武", sixKin: "父母", branch: "戌土", element: "土", shiYing: "" },
];

describe("LiuYaoBoard · 周易六爻三位一体卦象", () => {
  it("传入六爻数据时渲染本卦爻象、六神、六亲、世应与动爻", () => {
    render(<LiuYaoBoard yaos={YAOS} />);

    // 卦名由传入的六爻真实推得（下乾上震 → 雷天大壮），不是固定卦
    expect(screen.getAllByText(/雷天大壮/).length).toBeGreaterThan(0);
    expect(screen.getByText("本卦")).toBeInTheDocument();
    expect(screen.getByText("互卦")).toBeInTheDocument();
    expect(screen.getByText("之卦")).toBeInTheDocument();

    expect(screen.getByText("青龙")).toBeInTheDocument();
    expect(screen.getByText("玄武")).toBeInTheDocument();
    expect(screen.getByText("世")).toBeInTheDocument();
    expect(screen.getByText("应")).toBeInTheDocument();
    expect(screen.getByText("妻财")).toBeInTheDocument();
  });

  it("支持在 本卦、之卦 与 互卦 之间无缝切换", () => {
    render(<LiuYaoBoard yaos={YAOS} />);

    const huBtn = screen.getByRole("radio", { name: /互卦/ });
    fireEvent.click(huBtn);
    expect(screen.getByText(/互卦 \(事之中变\)/)).toBeInTheDocument();

    const bianBtn = screen.getByRole("radio", { name: /之卦/ });
    fireEvent.click(bianBtn);
    expect(screen.getByText(/之卦 \/ 变卦 \(事之后果\)/)).toBeInTheDocument();

    const benBtn = screen.getByRole("radio", { name: /本卦/ });
    fireEvent.click(benBtn);
    expect(screen.getByText(/本卦 \(事之根本\)/)).toBeInTheDocument();
  });

  it("卦象单选组支持方向键并切换真实内容", async () => {
    render(<LiuYaoBoard yaos={YAOS} />);
    const original = screen.getByRole("radio", { name: /本卦/ });
    expect(original).toHaveAttribute("aria-checked", "true");
    original.focus(); fireEvent.keyDown(original, { key: "ArrowRight" });
    const changed = screen.getByRole("radio", { name: /之卦/ });
    await waitFor(() => expect(changed).toHaveAttribute("aria-checked", "true"));
    expect(screen.getByText(/之卦 \/ 变卦 \(事之后果\)/)).toBeInTheDocument();
  });

  it("无六爻数据时显示未取数，绝不回落固定卦/六神/六亲", () => {
    render(<LiuYaoBoard />);

    expect(screen.getByRole("alert")).toHaveTextContent(/未取数/);
    // 旧兜底固定卦（火水未济 + 六神世应）一律不再出现
    expect(screen.queryByText(/火水未济/)).toBeNull();
    expect(screen.queryByText("青龙")).toBeNull();
    expect(screen.queryByText("玄武")).toBeNull();
    expect(screen.queryByText("世")).toBeNull();
    expect(screen.queryByText("应")).toBeNull();
    expect(screen.queryByRole("radio", { name: /本卦/ })).toBeNull();
    expect(screen.queryByRole("radio", { name: /互卦/ })).toBeNull();
  });

  it("yaos 数量不足 6 爻同样视为未取数", () => {
    render(<LiuYaoBoard yaos={YAOS.slice(0, 4)} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/未取数/);
    expect(screen.queryByText(/雷天大壮/)).toBeNull();
  });

  it("result.yaos 缺六神/六亲字段时如实留空，不补造固定值", () => {
    render(
      <LiuYaoBoard
        result={{ yaos: [{ yin: false }, { yin: false }, { yin: false }, { yin: true }, { yin: true }, { yin: true }] }}
      />,
    );
    // 上三爻阳、下三爻阴 → 上乾下坤 → 天地否（由真实线值推得）
    expect(screen.getAllByText(/天地否/).length).toBeGreaterThan(0);
    expect(screen.queryByText("青龙")).toBeNull();
    expect(screen.queryByText("父母")).toBeNull();
    // 缺字段处如实显示占位符
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(6);
  });

  it("支持传入自定义农历干支与旬空（未取数时仍如实显示四柱）", () => {
    const customResult = {
      nongli: {
        monthGanZi: "丙戌月",
        dayGanZi: "戊寅日",
        xunKong: "申酉",
      },
    };
    render(<LiuYaoBoard result={customResult} />);

    expect(screen.getByText("丙戌月")).toBeInTheDocument();
    expect(screen.getByText("戊寅日")).toBeInTheDocument();
    expect(screen.getByText("申酉")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/未取数/);
  });
});
