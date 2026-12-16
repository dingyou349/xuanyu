import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  resolveCollisionFreeLabels,
  type LabelInput,
  type ResolvedLabel,
} from "../src/components/observatory/resolveCollisionFreeLabels";
import { ObservatoryCompassBar } from "../src/components/observatory/ObservatoryCompassBar";

function boxesOverlap(a: ResolvedLabel, b: ResolvedLabel, width: number, height: number): boolean {
  const xOverlap = Math.min(a.labelX + width / 2, b.labelX + width / 2) - Math.max(a.labelX - width / 2, b.labelX - width / 2);
  const yOverlap = Math.min(a.labelY + height / 2, b.labelY + height / 2) - Math.max(a.labelY - height / 2, b.labelY - height / 2);
  return xOverlap > 0.5 && yOverlap > 0.5;
}

describe("resolveCollisionFreeLabels", () => {
  it("separates a tight 5-body Capricorn stellium with zero box overlap", () => {
    const stellium: LabelInput[] = [
      { id: "Sun", x: 300, y: 240, width: 72, height: 22, priority: 100 },
      { id: "Mercury", x: 304, y: 242, width: 72, height: 22, priority: 85 },
      { id: "Venus", x: 298, y: 238, width: 72, height: 22, priority: 80 },
      { id: "Mars", x: 302, y: 244, width: 72, height: 22, priority: 75 },
      { id: "Saturn", x: 300, y: 240, width: 72, height: 22, priority: 70 },
    ];
    const resolved = resolveCollisionFreeLabels(stellium, { width: 800, height: 600, padding: 12 });
    expect(resolved).toHaveLength(5);

    // Highest priority body anchors in place; colliding bodies displace with leaders.
    expect(resolved[0].displaced).toBe(false);
    expect(resolved[0].leaderLength).toBe(0);
    for (let i = 1; i < resolved.length; i += 1) {
      expect(resolved[i].displaced).toBe(true);
      expect(resolved[i].leaderLength).toBeGreaterThan(10);
    }

    // No pair of resolved boxes overlaps.
    for (let i = 0; i < resolved.length; i += 1) {
      for (let j = i + 1; j < resolved.length; j += 1) {
        expect(boxesOverlap(resolved[i], resolved[j], 72, 22)).toBe(false);
      }
    }
  });

  it("keeps priority stability regardless of input ordering", () => {
    const first: LabelInput[] = [
      { id: "Pluto", x: 200, y: 200, width: 64, height: 20, priority: 20 },
      { id: "Moon", x: 200, y: 200, width: 64, height: 20, priority: 95 },
    ];
    const reversed: LabelInput[] = [first[1], first[0]];

    const resA = resolveCollisionFreeLabels(first, { width: 600, height: 400 });
    const resB = resolveCollisionFreeLabels(reversed, { width: 600, height: 400 });

    const moonA = resA.find((item) => item.id === "Moon")!;
    const plutoA = resA.find((item) => item.id === "Pluto")!;
    const moonB = resB.find((item) => item.id === "Moon")!;
    const plutoB = resB.find((item) => item.id === "Pluto")!;

    expect(moonA.displaced).toBe(false);
    expect(moonB.displaced).toBe(false);
    expect(plutoA.displaced).toBe(true);
    expect(plutoB.displaced).toBe(true);
    expect(plutoA.labelX).toBeCloseTo(plutoB.labelX, 5);
    expect(plutoA.labelY).toBeCloseTo(plutoB.labelY, 5);
  });

  it("clamps all labels cleanly inside viewport padding bounds", () => {
    const cornerBodies: LabelInput[] = [
      { id: "TopLeft", x: 4, y: 4, width: 80, height: 24, priority: 90 },
      { id: "BottomRight", x: 388, y: 298, width: 80, height: 24, priority: 80 },
      { id: "NearTopLeft", x: 6, y: 6, width: 80, height: 24, priority: 60 },
    ];
    const bounds = { width: 390, height: 300, padding: 10 };
    const resolved = resolveCollisionFreeLabels(cornerBodies, bounds);

    for (const item of resolved) {
      expect(item.labelX - 40).toBeGreaterThanOrEqual(10 - 0.001);
      expect(item.labelX + 40).toBeLessThanOrEqual(380 + 0.001);
      expect(item.labelY - 12).toBeGreaterThanOrEqual(10 - 0.001);
      expect(item.labelY + 12).toBeLessThanOrEqual(290 + 0.001);
    }
    expect(boxesOverlap(resolved[0], resolved[2], 80, 24)).toBe(false);
  });
});

describe("ObservatoryCompassBar", () => {
  it("renders horizon cardinal azimuth, altitude, and FOV and celestial ecliptic/pitch/zoom", () => {
    const { rerender } = render(
      createElement(ObservatoryCompassBar, { mode: "horizon", azimuthDeg: 45, altitudeDeg: 28.4, fovDeg: 60 }),
    );
    const horizon = screen.getByRole("status", { name: "天球方位罗盘" });
    expect(horizon).toHaveAttribute("data-canvas-glass", "dense");
    expect(horizon).toHaveTextContent("NE");
    expect(horizon).toHaveTextContent("045°");
    expect(horizon).toHaveTextContent("仰角28.4°");
    expect(horizon).toHaveTextContent("视场60°");

    rerender(
      createElement(ObservatoryCompassBar, {
        mode: "celestial",
        eclipticLonDeg: 280.45,
        altitudeDeg: -12.5,
        zoomPercent: 125,
      }),
    );
    const celestial = screen.getByRole("status", { name: "黄道观测罗盘" });
    expect(celestial).toHaveAttribute("data-canvas-glass", "dense");
    expect(celestial).toHaveTextContent("黄经280.4°");
    expect(celestial).toHaveTextContent("俯仰-12.5°");
    expect(celestial).toHaveTextContent("缩放125%");
  });
});
