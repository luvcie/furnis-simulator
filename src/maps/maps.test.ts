import { describe, expect, test } from "bun:test";
import { exportApartmentFile, importApartmentFile } from "../photos/backup.ts";
import {
  buildWallCollisionBoxes,
  detectClosedRooms,
  partitionWallSpans,
  polygonArea,
  resolveWallCollisions,
} from "./geometry.ts";
import { renderMapPreviewSvg } from "./preview.ts";
import {
  createStarterAngledLoft,
  createStarterOneBedroom,
  deleteCustomMap,
  listCustomMaps,
  saveCustomMap,
} from "./storage.ts";
import { formatArea, formatLength, parseLength } from "./units.ts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
}

describe("units", () => {
  test("parses metric (including French comma decimals) and imperial lengths", () => {
    expect(parseLength("4.25", "metric")).toBeCloseTo(4.25, 4);
    expect(parseLength("4,25", "metric")).toBeCloseTo(4.25, 4);
    expect(parseLength("425cm", "metric")).toBeCloseTo(4.25, 4);
    expect(parseLength("850mm", "metric")).toBeCloseTo(0.85, 4);
    expect(parseLength("12' 6\"", "metric")).toBeCloseTo(3.81, 4);
    expect(parseLength("10ft", "metric")).toBeCloseTo(3.048, 4);
    expect(parseLength("36in", "imperial")).toBeCloseTo(0.9144, 4);
    expect(parseLength("10", "imperial")).toBeCloseTo(3.048, 4);
    expect(parseLength("abc", "metric")).toBeNull();
  });

  test("formats lengths and areas in metric and imperial", () => {
    expect(formatLength(4.25, "metric")).toBe("4.25 m");
    expect(formatLength(0.85, "metric")).toBe("85 cm");
    expect(formatLength(3.048, "imperial")).toBe("10'");
    expect(formatLength(3.81, "imperial")).toBe("12' 6\"");
    expect(formatArea(48, "metric")).toBe("48 m²");
    expect(formatArea(10, "imperial")).toBe("108 sq ft");
  });
});

describe("geometry", () => {
  test("auto-detects closed rooms for rectangular and multi-room layouts", () => {
    const starter = createStarterOneBedroom();
    const rooms = detectClosedRooms(starter.walls);
    expect(rooms.length).toBe(3);
    const total = rooms.reduce((sum, r) => sum + polygonArea(r.points), 0);
    expect(total).toBeCloseTo(48, 1);
  });

  test("auto-detects closed rooms with angled walls", () => {
    const loft = createStarterAngledLoft();
    const rooms = detectClosedRooms(loft.walls);
    expect(rooms.length).toBe(2);
    // 8 * 6.2 - 2 * (0.5 * 1.6 * 1.4) = 49.6 - 2.24 = 47.36 m²
    const total = rooms.reduce((sum, r) => sum + polygonArea(r.points), 0);
    expect(total).toBeCloseTo(47.36, 1);
  });

  test("partitions wall spans cleanly around doors and keeps doorways walkable", () => {
    const starter = createStarterOneBedroom();
    const divWall = starter.walls.find((w) => w.id === "w-div-v")!;
    const spans = partitionWallSpans(divWall, starter.openings);
    expect(spans.openings.length).toBe(2);
    expect(spans.solids.length).toBe(3);

    const boxes = buildWallCollisionBoxes(starter);
    // Point directly inside doorway at x=4.6, z=2.2 should stay free!
    const throughDoor = resolveWallCollisions(4.6, 2.2, 0.25, boxes);
    expect(Math.hypot(throughDoor.x - 4.6, throughDoor.z - 2.2)).toBeLessThan(0.01);

    // Point penetrating solid wall at x=4.5, z=0.8 should be pushed away from x=4.6.
    const hitWall = resolveWallCollisions(4.5, 0.8, 0.25, boxes);
    expect(hitWall.x).toBeLessThan(4.35);
  });

  test("resolves circle collisions cleanly against 45-degree angled walls", () => {
    const loft = createStarterAngledLoft();
    const boxes = buildWallCollisionBoxes(loft);
    // Wall w1 goes from (0, 1.4) to (1.6, 0). Midpoint is (0.8, 0.7).
    // Pushing a player at (0.85, 0.75) with radius 0.3 should move them cleanly inward (+x, +z).
    const pushed = resolveWallCollisions(0.85, 0.75, 0.3, boxes);
    expect(pushed.x).toBeGreaterThan(0.95);
    expect(pushed.z).toBeGreaterThan(0.85);
  });
});

describe("storage & preview", () => {
  test("a failed save can retry only while its last saved revision still exists", () => {
    const store = memoryStorage();
    const saved = saveCustomMap(createStarterOneBedroom(), store);
    const draft = { ...saved, name: "Local draft" };
    const full = { ...store, setItem() { throw new Error("Storage full"); } };
    expect(() => saveCustomMap(draft, full, saved.updatedAt)).toThrow("Storage full");
    const newer = saveCustomMap({ ...saved, name: "Other tab" }, store, saved.updatedAt);
    expect(newer.updatedAt).toBeGreaterThan(saved.updatedAt);
    expect(() => saveCustomMap(draft, store, saved.updatedAt)).toThrow("another tab");
    expect(listCustomMaps(store)[0].name).toBe("Other tab");
    deleteCustomMap(saved.id, store);
    expect(() => saveCustomMap(newer, store, newer.updatedAt)).toThrow("another tab");
    expect(listCustomMaps(store)).toEqual([]);
  });

  test("saves, lists, exports, imports, and deletes custom maps", async () => {
    const store = memoryStorage();
    const map = createStarterOneBedroom("Paris Studio");
    saveCustomMap(map, store);
    expect(listCustomMaps(store).length).toBe(1);
    expect(listCustomMaps(store)[0].name).toBe("Paris Studio");

    const file = await exportApartmentFile(map);
    const imported = await importApartmentFile(new File([file], "apartment.json"));
    expect(imported).not.toBeNull();
    expect(imported?.id).not.toBe(map.id);
    expect(imported?.walls.length).toBe(map.walls.length);

    const svg = renderMapPreviewSvg(map);
    expect(svg).toContain("<svg");
    expect(svg).toContain("<polygon");

    deleteCustomMap(map.id, store);
    expect(listCustomMaps(store).length).toBe(0);
  });
});
