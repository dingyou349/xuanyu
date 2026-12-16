// @ts-nocheck
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tarotCaseForArchive } from "../src/renderers/tarot/tarotCaseArchive";
import { CORE78 } from "../src/renderers/tarot/decks/core78";
import { MINCHIATE_CARDS } from "../src/renderers/tarot/decks/minchiate";
import { LENORMAND_CARDS } from "../src/renderers/tarot/decks/lenormand";
import { CARTOMANCY_CARDS } from "../src/renderers/tarot/decks/cartomancy";
import { getDeckCards } from "../src/renderers/tarot/engine/deckRegistry";
import { sourceCardArtUrl, sourceDeckArtTier, sourceDeckArtTierMeta, sourceDeckHasRealArt } from "../src/renderers/tarot/starqueCardArt";
import type { Chart } from "../src/types";

describe("塔罗事盘保存", () => {
  const chart: Chart = {
    kind: "tarot", name: "合成案例", coreVersion: "test", calculatedAt: "2026-11-12T00:00:00Z",
    params: { date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown", cityName: "旧地点" },
    result: { tarot: { nativeSnapshot: { context: { castTime: "2026-11-12 10:20:30", lat: "31n14", lon: "121e30", zone: "+09:00", cityName: "新地点", seedMode: "manual" }, request: { seed: "样例" }, result: { reading: { draws: [] } } } } },
  };

  it("从已确认抽牌上下文创建事盘，保留抽牌快照并准确记录时地", () => {
    const saved = tarotCaseForArchive(chart);
    expect(saved.recordType).toBe("case");
    expect(saved.params).toMatchObject({ date: "2026-11-12", time: "10:20:30", zone: "+09:00", latitude: 31 + 14 / 60, longitude: 121.5, cityName: "新地点" });
    expect(saved.result).toEqual(chart.result);
    expect(chart.params.cityName).toBe("旧地点");
  });

  it("无当前抽牌或缺少已确认时地时拒绝生成误导性事盘", () => {
    expect(() => tarotCaseForArchive({ ...chart, result: {} })).toThrow(/抽牌/);
    const snapshot = (chart.result as any).tarot.nativeSnapshot;
    expect(() => tarotCaseForArchive({ ...chart, result: { tarot: { nativeSnapshot: { ...snapshot, context: { ...snapshot.context, lat: "" } } } } })).toThrow(/时地/);
  });
});

describe("historical card images", () => {
  it.each([
    ["rws", 78, 850, "Public domain"],
    ["wirth", 22, 850, "Public domain"],
    ["egyptian", 22, 640, "CC0-1.0"],
    ["etteilla", 78, 850, "Public domain"],
    ["golden_dawn", 78, 850, "Public domain"],
    ["bota", 78, 850, "Public domain"],
    ["sibilla", 52, 850, "Public domain"],
  ])("matches the archived high-resolution %s scans to every card", (deck, count, minHeight, license) => {
    const root = join(process.cwd(), "public");
    const manifest = JSON.parse(readFileSync(join(root, "tarot-art", "historical-sources.json"), "utf8"));
    const records = manifest.filter((record) => record.deck === deck);
    const cards = getDeckCards(deck);
    expect(records).toHaveLength(count);
    expect(cards).toHaveLength(count);
    for (const card of cards) {
      const url = sourceCardArtUrl(deck, card);
      const record = records.find((r) => r.sid === card.sid);
      expect(record, card.sid).toMatchObject({ file: url, license });
      expect(record.height, card.sid).toBeGreaterThanOrEqual(minHeight);
      expect(createHash("sha256").update(readFileSync(join(root, url!))).digest("hex"), card.sid).toBe(record.sha256);
    }
  });

  it("matches all 36 Dondorf Lenormand cards by their standard identity", () => {
    expect(sourceDeckHasRealArt("lenormand")).toBe(true);
    for (const card of LENORMAND_CARDS) {
      const url = sourceCardArtUrl("lenormand", card);
      expect(url, card.name_en).toBe(`tarot-art/lenormand-dondorf/${card.sid}.webp`);
      expect(existsSync(join(process.cwd(), "public", url!)), card.name_en).toBe(true);
    }
    expect(sourceCardArtUrl("lenormand", { sid: "lenormand_00" })).toBeNull();
    expect(sourceCardArtUrl("lenormand", { sid: "lenormand_37" })).toBeNull();
  });

  it("matches all 52 playing cards by suit and rank", () => {
    expect(sourceDeckHasRealArt("cartomancy")).toBe(true);
    for (const card of CARTOMANCY_CARDS) {
      const url = sourceCardArtUrl("cartomancy", card);
      expect(url, card.name_en).toBe(`tarot-art/cartomancy/${card.sid}.webp`);
      expect(existsSync(join(process.cwd(), "public", url!)), card.name_en).toBe(true);
    }
    expect(sourceCardArtUrl("cartomancy", { sid: "card_hearts_14" })).toBeNull();
    expect(sourceCardArtUrl("cartomancy", { sid: "../../unknown" })).toBeNull();
  });

  it("maps the full Marseille deck by identity, including the switched Justice and Strength numbers", () => {
    expect(sourceDeckHasRealArt("tdm")).toBe(true);
    for (const card of CORE78) {
      const url = sourceCardArtUrl("tdm", card);
      expect(url, card.sid).toBe(`tarot-art/marseille-noblet/${card.sid}.webp`);
      expect(existsSync(join(process.cwd(), "public", url!)), card.sid).toBe(true);
    }
    expect(sourceCardArtUrl("tdm", { sid: "strength", arcana: "major", number: 8 })).toContain("strength.webp");
    expect(sourceCardArtUrl("tdm", { sid: "justice", arcana: "major", number: 11 })).toContain("justice.webp");
  });

  it("uses only the 73 documented Visconti images and explicitly falls back for the five gaps", () => {
    expect(sourceDeckHasRealArt("visconti")).toBe(true);
    const missing = new Set(["the_devil", "the_tower", "pentacles_knight", "swords_03", "cups_king"]);
    for (const card of CORE78) {
      const url = sourceCardArtUrl("visconti", card);
      if (missing.has(card.sid)) expect(url, card.sid).toBeNull();
      else {
        expect(url, card.sid).toBe(`tarot-art/visconti/${card.sid}.webp`);
        expect(existsSync(join(process.cwd(), "public", url!)), card.sid).toBe(true);
      }
    }
  });

  it("matches Minchiate elements and signs by meaning and leaves uncertain trumps as symbols", () => {
    expect(sourceDeckHasRealArt("minchiate")).toBe(true);
    const resolved = MINCHIATE_CARDS.map((card) => sourceCardArtUrl("minchiate", card));
    expect(resolved.filter(Boolean)).toHaveLength(91);
    for (const url of resolved.filter(Boolean)) expect(existsSync(join(process.cwd(), "public", url!)), url).toBe(true);
    expect(sourceCardArtUrl("minchiate", MINCHIATE_CARDS.find((c) => c.sid === "minchiate_elem_2"))).toContain("minchiate_elem_2.webp");
    expect(sourceCardArtUrl("minchiate", MINCHIATE_CARDS.find((c) => c.sid === "the_magician"))).toBeNull();
    expect(sourceCardArtUrl("minchiate", { sid: "../../unknown", arcana: "minchiate_trump" })).toBeNull();
  });

  it("classifies all 14 decks into transparent visual provenance tiers", () => {
    for (const id of ["rws", "tdm", "etteilla", "visconti", "minchiate", "wirth", "egyptian", "lenormand", "sibilla", "cartomancy"]) {
      expect(sourceDeckArtTier(id), id).toBe("historical");
      expect(sourceDeckHasRealArt(id), id).toBe(true);
      expect(sourceDeckArtTierMeta(id).badge).toBe("历史馆藏真画");
    }
    for (const id of ["golden_dawn", "bota"]) {
      expect(sourceDeckArtTier(id), id).toBe("public_domain_skin");
      expect(sourceDeckHasRealArt(id), id).toBe(true);
      expect(sourceDeckArtTierMeta(id).badge).toBe("公版典籍皮肤");
    }
    for (const id of ["thoth", "kipper"]) {
      expect(sourceDeckArtTier(id), id).toBe("vector_art");
      expect(sourceDeckHasRealArt(id), id).toBe(false);
      expect(sourceDeckArtTierMeta(id).badge).toBe("流派精绘艺术");
    }
  });
});
