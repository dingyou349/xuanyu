// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { DianJiShelf } from "../src/dianji/DianJiShelf";
import {
  DIANJI_FAVORITES_KEY,
  isDianjiFavorite,
  listDianjiFavorites,
  loadDianjiState,
  subscribeDianjiFavorites,
  toggleDianjiFavorite,
  type DianjiRecentEntry,
  type DianjiUiState,
} from "../src/dianji/dianjiState";
import type { DianjiBookSummary, DianjiCatalogResponse } from "../src/dianji/dianjiTypes";

function makeBook(partial: Partial<DianjiBookSummary> & Pick<DianjiBookSummary, "id" | "title" | "category">): DianjiBookSummary {
  return {
    author: "佚名",
    dynasty: "明",
    era: "明",
    completeness: "complete",
    completenessLabel: "足本",
    charCount: 100000,
    chapterCount: 4,
    provider: "kanripo",
    source: {
      provider: "kanripo",
      name: "漢籍リポジトリ",
      url: null,
      license: "CC BY-SA 4.0",
      licenseUrl: "",
      retrieved: "2026-10-01",
    },
    edition: null,
    editionNote: null,
    caveats: [],
    readingStatus: "source-punctuation-reflowed",
    punctuationStatus: "source",
    figureCount: 0,
    missingFigureCount: 0,
    layout: "reflow",
    headCount: 6,
    scanPages: 0,
    ...partial,
  };
}

const BOOKS: DianjiBookSummary[] = [
  makeBook({
    id: "book-smth",
    title: "三命通會",
    category: "八字命理",
    author: "萬民英",
    chapterCount: 12,
    charCount: 380000,
    completeness: "complete",
    completenessLabel: "足本",
  }),
  makeBook({
    id: "book-dts",
    title: "滴天髓（任氏闡微本）",
    category: "星象天文",
    dynasty: "清",
    era: "清",
    author: "任鐵樵",
    chapterCount: 4,
    charCount: 120000,
    completeness: "complete-as-source",
    completenessLabel: "据底本足本",
  }),
  makeBook({
    id: "book-qm",
    title: "奇門統宗",
    category: "相法",
    dynasty: "清",
    era: "清",
    chapterCount: 8,
    charCount: 240000,
    completeness: "partial",
    completenessLabel: "残本",
  }),
];

const CATEGORIES = [
  { name: "八字命理", count: 1 },
  { name: "星象天文", count: 1 },
  { name: "紫微斗數", count: 0 },
  { name: "奇門遁甲", count: 0 },
  { name: "大六壬", count: 0 },
  { name: "周易占卜", count: 0 },
  { name: "堪輿風水", count: 0 },
  { name: "相法", count: 1 },
  { name: "擇吉通書", count: 0 },
];

const CATALOG: DianjiCatalogResponse = {
  categories: CATEGORIES,
  books: BOOKS,
  totals: { books: BOOKS.length, chapters: 24, chars: 740000 },
  generated: "2026-10-01",
};

const RECENT: DianjiRecentEntry[] = [
  {
    book: "book-dts",
    title: "滴天髓（任氏闡微本）",
    category: "星象天文",
    chapter: 1,
    chapterTitle: "通神論",
    paragraph: 2,
    totalChapters: 4,
    snippet: "欲識三元萬法宗，先觀帝載與神功。",
    ts: 1730000500000,
  },
];

describe("DianJi bookshelf upgrade (favorites, scopes, spine sort, overflow category bar)", () => {
  beforeEach(() => {
    window.localStorage.removeItem(DIANJI_FAVORITES_KEY);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(DIANJI_FAVORITES_KEY);
  });

  it("persists favorites in localStorage and notifies subscribers", () => {
    const listener = vi.fn();
    const unsub = subscribeDianjiFavorites(listener);
    expect(listDianjiFavorites()).toEqual([]);

    expect(toggleDianjiFavorite("book-smth")).toEqual(["book-smth"]);
    expect(isDianjiFavorite("book-smth")).toBe(true);
    expect(listDianjiFavorites()).toEqual(["book-smth"]);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(toggleDianjiFavorite("book-smth")).toEqual([]);
    expect(isDianjiFavorite("book-smth")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsub();
  });

  it("supports cover star bookmarking, scope tabs, spine sorting, and overflow category echo", () => {
    const onOpenBook = vi.fn();

    function Harness() {
      const [st, setSt] = React.useState<DianjiUiState>(() => ({
        ...loadDianjiState(),
        listMode: "spines",
      }));
      return (
        <DianJiShelf
          catalog={CATALOG}
          state={st}
          recent={RECENT}
          shelfQuery=""
          onClearShelfQuery={() => {}}
          onTriggerFullSearch={() => {}}
          onPatchState={(patch) => setSt((prev) => ({ ...prev, ...patch }))}
          onOpenBook={onOpenBook}
        />
      );
    }

    render(<Harness />);

    const cardIds = () =>
      Array.from(document.querySelectorAll<HTMLElement>("article.xy-dj-book-folio[data-book]")).map((el) =>
        el.getAttribute("data-book"),
      );

    // 0. Codex cover aesthetics: upright slip, dynasty seal, big-volume corners, and non-complete-only ribbon
    const smthCard = document.querySelector<HTMLElement>('article.xy-dj-book-folio[data-book="book-smth"]');
    const qmCard = document.querySelector<HTMLElement>('article.xy-dj-book-folio[data-book="book-qm"]');
    expect(smthCard?.querySelector(".xy-dj-codex-volume")?.getAttribute("data-corners")).toBe("true");
    expect(smthCard?.querySelector(".xy-dj-codex-seal")?.textContent).toBe("明");
    expect(smthCard?.querySelector(".xy-dj-codex-ribbon")).toBeNull();
    expect(qmCard?.querySelector(".xy-dj-codex-ribbon")?.textContent).toBe("残本");

    // 1. Star favorite directly on book cover without opening the book
    const favBtn = screen.getByRole("button", { name: "收藏《三命通會》到我的藏书" });
    fireEvent.click(favBtn);
    expect(onOpenBook).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "取消收藏《三命通會》" }).getAttribute("aria-pressed")).toBe("true");

    // 2. Scope filter: 我的藏书 shows only starred book
    fireEvent.click(screen.getByRole("button", { name: /^我的藏书/ }));
    expect(cardIds()).toEqual(["book-smth"]);

    // 3. Scope filter: 在读 shows only books with recent progress
    fireEvent.click(screen.getByRole("button", { name: /^在读/ }));
    expect(cardIds()).toEqual(["book-dts"]);

    // Return to 全部典籍
    fireEvent.click(screen.getByRole("button", { name: /^全部\s*3$/ }));
    expect(cardIds()).toEqual(["book-smth", "book-dts", "book-qm"]);

    // 4. Spine-mode sort control: sort by 最近阅读 puts recent book first
    const sortSelect = screen.getByLabelText("书架排序方式") as HTMLSelectElement;
    fireEvent.change(sortSelect, { target: { value: "recent" } });
    expect(cardIds()[0]).toBe("book-dts");

    // Sort by 字数最多
    fireEvent.change(sortSelect, { target: { value: "chars" } });
    expect(cardIds()).toEqual(["book-smth", "book-qm", "book-dts"]);

    // 5. Overflow category tray toggle + collapsed label echo for active overflow category
    const moreToggle = screen.getByTestId("dianji-cat-overflow-toggle");
    expect(moreToggle.textContent).toContain("更多门类 (2)");
    fireEvent.click(moreToggle);
    fireEvent.click(screen.getByRole("button", { name: /相法/ }));
    expect(cardIds()).toEqual(["book-qm"]);

    // Collapse overflow tray -> toggle button echoes selected overflow category name
    fireEvent.click(moreToggle);
    expect(moreToggle.textContent).toContain("相法 · 更多 (2)");
  });
});
