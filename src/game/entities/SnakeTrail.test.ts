import { describe, expect, it } from "vitest";
import { buildSegments } from "../../core/rules/movement";
import type { Point } from "../../core/WorldState";
import {
  appendTrailSample,
  captureInterpolatedPoints,
  copyPoints,
  createClientRenderTrail,
  rebuildSegmentsFromTail,
} from "./SnakeTrail";

describe("client render trail", () => {
  it("matches the authoritative segment builder with the opposite storage order", () => {
    const newestFirst: Point[] = [];
    const trail = createClientRenderTrail();
    for (let i = 0; i < 180; i++) {
      const point = { x: i * 3, y: Math.sin(i / 18) * 60 };
      newestFirst.unshift(point);
      appendTrailSample(trail, point.x, point.y, 10_000);
    }

    const expected = buildSegments(newestFirst, newestFirst[0].x, newestFirst[0].y, 32, 12);
    const actual: Point[] = [];
    rebuildSegmentsFromTail(actual, trail, newestFirst[0].x, newestFirst[0].y, 32, 12);

    expect(actual).toHaveLength(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(actual[i].x).toBeCloseTo(expected[i].x, 8);
      expect(actual[i].y).toBeCloseTo(expected[i].y, 8);
    }
  });

  it("captures the currently rendered points without replacing pooled objects", () => {
    const previous = [{ x: 0, y: 0 }, { x: -10, y: 0 }];
    const current = [{ x: 20, y: 10 }, { x: 10, y: 10 }];
    const identities = [...previous];

    captureInterpolatedPoints(previous, current, 0.25);

    expect(previous).toEqual([{ x: 5, y: 2.5 }, { x: -5, y: 2.5 }]);
    expect(previous[0]).toBe(identities[0]);
    expect(previous[1]).toBe(identities[1]);

    const copyIdentities = [...previous];
    copyPoints(previous, current);
    expect(previous).toEqual(current);
    expect(previous[0]).toBe(copyIdentities[0]);
    expect(previous[1]).toBe(copyIdentities[1]);
  });

  it("bounds old samples while retaining enough arc length", () => {
    const trail = createClientRenderTrail();
    for (let x = 0; x < 5_000; x += 2) appendTrailSample(trail, x, 0, 240);

    expect(trail.distance).toBeGreaterThanOrEqual(240);
    expect(trail.distance).toBeLessThan(243);
    expect(trail.points.length - trail.start).toBeLessThan(130);
  });
});
