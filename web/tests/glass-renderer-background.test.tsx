import { describe, expect, it } from "vitest";
import { glassBackgrounds, glassBackgroundFor } from "../src/components/ui/liquid-glass/mount-glass-lens";

describe("glass background selection", () => {
  it("exposes exactly the same local assets used by each theme", () => {
    const root = document.createElement("div");
    expect(glassBackgroundFor(root)).toBe(glassBackgrounds.ink);
    root.dataset.theme = "paper";
    expect(glassBackgroundFor(root)).toBe(glassBackgrounds.xuan);
    root.dataset.horosaTone = "snow";
    expect(glassBackgroundFor(root)).toBe(glassBackgrounds.snow);
    expect(new Set(Object.values(glassBackgrounds)).size).toBe(3);
  });
});
