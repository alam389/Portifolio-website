import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rackets } from "@/data";
import {
  FOV,
  dimensionLines,
  dragTurn,
  frameShot,
  labelOffset,
  liesDown,
  showroomShot,
  showroomSpacing,
  withDimensions,
  type Bounds3,
} from "./racketView";

const racket: Bounds3 = { min: [-0.1, 0, -0.015], max: [0.1, 0.675, 0.015] };
const visible = (distance: number) => 2 * distance * Math.tan((FOV * Math.PI) / 360);

describe("frameShot", () => {
  it("fits the whole racket and looks at its middle", () => {
    const shot = frameShot(racket, [0, 0, 1], 0.8);
    expect(shot.target[1]).toBeCloseTo(0.3375);
    expect(visible(shot.distance - 0.015)).toBeGreaterThan(0.675);
  });

  it("backs away when the stage is narrow", () => {
    const wide = frameShot(racket, [0, 0, 1], 1);
    const narrow = frameShot(racket, [0, 0, 1], 0.2);
    expect(narrow.distance).toBeGreaterThan(wide.distance);
    expect(visible(narrow.distance - 0.015) * 0.2).toBeGreaterThan(0.2);
  });

  it("lays the racket along a wide stage and fits it both ways", () => {
    const aspect = 2.7;
    const { distance } = frameShot(racket, [0, 0, 1], aspect);
    const height = visible(distance - 0.015);
    expect(liesDown(aspect)).toBe(true);
    expect(height).toBeGreaterThan(0.2);
    expect(height * aspect).toBeGreaterThan(0.675);
    expect(0.675 / (height * aspect)).toBeGreaterThan(0.8);
  });

  it("stands the racket up on a phone stage", () => {
    expect(liesDown(342 / 448)).toBe(false);
    expect(liesDown(272 / 416)).toBe(false);
  });

  it("returns a unit direction", () => {
    expect(Math.hypot(...frameShot(racket, [3, 1, 2], 1).direction)).toBeCloseTo(1);
  });
});

describe("showroom", () => {
  it("shows a whole standing racket", () => {
    expect(visible(showroomShot().distance)).toBeGreaterThan(0.675);
  });

  it.each([272 / 364, 390 / 508, 1344 / 532])("keeps both rackets apart and in view at aspect %f", (aspect) => {
    const spacing = showroomSpacing(aspect);
    const halfWidth = (visible(showroomShot().distance) * aspect) / 2;
    expect(spacing).toBeGreaterThan(0.1);
    expect(spacing + 0.1).toBeLessThan(halfWidth);
  });
});

describe("dragTurn", () => {
  it("rolls a lying racket when the mouse moves down", () => {
    expect(dragTurn(0, 100, 400, false).left).toBeCloseTo(-Math.PI / 2);
  });

  it("turns on a sideways swipe, so vertical swipes stay with the page", () => {
    expect(dragTurn(0, 100, 400, true)).toEqual({ left: 0, up: 0 });
    expect(dragTurn(100, 0, 400, true).left).toBeCloseTo(Math.PI / 2);
  });
});

describe("dimensions", () => {
  it("puts lying labels beyond the tip, above and below, with the head on the left", () => {
    const [length, head, opening] = rackets[0].dimensions;
    expect(labelOffset(head, true)).toBe("translate(calc(-100% - 10px), -50%)");
    expect(labelOffset(length, true)).toBe("translate(-50%, calc(-100% - 8px))");
    expect(labelOffset(opening, true)).toBe("translate(-50%, 8px)");
  });

  it("draws a line and two ticks each, in metres", () => {
    const points = dimensionLines([{ label: "Length", value: "", from: [120, 0], to: [120, 675] }]);
    expect(points).toHaveLength(18);
    expect(points.slice(0, 6)).toEqual([0.12, 0, 0, 0.12, 0.675, 0]);
  });

  it("widens the box to include the lines", () => {
    const box = withDimensions(racket, rackets[0].dimensions);
    expect(box.max[0]).toBeCloseTo(0.114);
    expect(box.min[1]).toBe(0);
  });

  it.each(rackets.flatMap((r) => r.dimensions.map((d) => [r.name, d] as const)))(
    "%s: the label matches the line's length",
    (_, d) => {
      const length = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]);
      expect(Math.abs(length - parseFloat(d.value))).toBeLessThan(0.6);
    },
  );
});

describe("racket files", () => {
  it.each(rackets)("$name has its model, paint and poster", ({ id, surfaceMaps, poster }) => {
    const files = ["model.glb", "frame.webp", "shaft.webp"];
    if (surfaceMaps) files.push("frame-surface.webp", "shaft-surface.webp");
    for (const f of files) expect(existsSync(`public/rackets/${id}/${f}`)).toBe(true);
    expect(existsSync(`public${poster.src}`)).toBe(true);
  });
});
