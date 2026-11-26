import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";

vi.mock("../src/renderers/shusuan/TiebanFrameworkPanel", () => ({
  TiebanFrameworkPanel: ({ opts }: { opts: { birthYear?: number } }) => <output aria-label="铁板实际出生年">{String(opts.birthYear)}</output>,
}));
describe("v3.12 shusuan civil birth year", () => {
  it.each([["-0044-03-15", -44], ["-44/03/15", -44], ["1/01/01", 1], ["0001-01-01", 1], ["2003-11-28", 2003]])("passes the full year from %s to the actual panel", (date, year) => {
    render(<ShuSuanBoard chart={{ kind: "tieban", params: { date, time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} } as any} />);
    expect(screen.getByLabelText("铁板实际出生年")).toHaveTextContent(String(year));
  });
});
