import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StarqueMeanings } from "../src/renderers/tarot/StarqueNativeInsights";

const draws = [{ card: { id: 1, name_cn: "测试牌" } }];

afterEach(cleanup);

describe("牌义来源提示", () => {
  it.each(["lenormand", "kipper", "sibilla", "cartomancy"])(
    "%s 的牌义不归给韦特的塔罗著作", (deckId) => {
      render(<StarqueMeanings draws={draws} deckId={deckId} />);
      expect(screen.getByText(/牌义来自本项目内置牌库/)).toBeTruthy();
      expect(screen.queryByText(/A\.E\. Waite/)).toBeNull();
    },
  );

  it("78 张体系将韦特著作列为部分释义的参考来源", () => {
    render(<StarqueMeanings draws={draws} deckId="rws" />);
    expect(screen.getByText(/部分.*参考 A\.E\. Waite/)).toBeTruthy();
  });
});
