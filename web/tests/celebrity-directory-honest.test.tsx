import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  CELEBRITIES,
  CelebrityDirectory,
} from "../src/renderers/CelebrityDirectory";

/**
 * 名人案例库（严禁造假口径）：
 * 这 6 条手写命例并非随包 AstroDatabank 真库（59,199 人）中的可核验档案，
 * 因此不得声称 "AA RATING MASTERS / 全AA级权威档案"，必须标注为示例命例。
 */
describe("名人案例库：不得冒充 AstroDatabank AA 级权威档案", () => {
  it("数据不得携带 AA 评级或不可核验的权威出处", () => {
    expect(CELEBRITIES.length).toBeGreaterThan(0);
    for (const c of CELEBRITIES) {
      expect((c as unknown as Record<string, unknown>).rodden).toBeUndefined();
      expect(JSON.stringify(c)).not.toMatch(
        /AA级|AA 级|Birth Certificate|教区|洗礼|官方出生|AstroDatabank/
      );
    }
  });

  it("界面必须标注为示例命例，不得出现 AA 权威标签与 Rodden 评级", () => {
    render(<CelebrityDirectory onSelect={vi.fn()} />);
    expect(screen.queryByText(/AA RATING MASTERS/)).toBeNull();
    expect(screen.queryByText(/全AA级权威档案/)).toBeNull();
    expect(screen.queryByText(/Rodden/)).toBeNull();
    expect(screen.getAllByText(/示例/).length).toBeGreaterThan(0);
  });
});
