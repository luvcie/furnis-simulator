import { expect, test } from "bun:test";
import { createFurniture } from "../map-editor/furniture.ts";
import { fitsSurface } from "../maps/belongings.ts";
import { normalizeApartmentMap } from "../maps/schema.ts";
import { addFromPreset } from "./presets.ts";
import { agentSnapshot, parseSuggestions, proposedBelongings, type Suggestion } from "./suggestions.ts";

const cup: Suggestion = { label: "Blue mug", kind: "mug", confidence: "high", x: 0.3, z: 0, color: "#456789" };
const input = { version: 1 as const, apartmentId: "apt", furnitureId: "desk", items: [cup] };

test("only additive suggestion fields cross the import boundary", () => {
  const untrusted = { ...cup, id: "original", photoIds: ["private"], location: "inside", modelId: "other" };
  expect(parseSuggestions({ ...input, items: [untrusted] })).toEqual(input);
  for (const bad of [null, {}, { ...input, apartmentId: "" }, { ...input, items: [] }, { ...input, items: Array(101).fill(cup) }]) {
    expect(() => parseSuggestions(bad)).toThrow();
  }
  for (const changes of [{ label: " " }, { kind: "toString" }, { confidence: "certain" },
    { width: 0 }, { angle: Infinity }, { x: null }, { z: undefined }, { note: 12 }, { color: "red" }]) {
    expect(() => parseSuggestions({ ...input, items: [{ ...cup, ...changes }] })).toThrow();
  }
});

test("inferred dimensions and rotation are used during placement without disturbing existing items", () => {
  const existing = addFromPreset("laptop", [], 1.4, 0.7);
  const items = proposedBelongings([cup, { ...cup, width: 0.3, angle: Math.PI / 2 },
    { ...cup, width: 2 }], [existing], 1.4, 0.7);
  expect(items[0].x).toBe(0.3);
  expect(items[1].x).not.toBe(0.3);
  expect(items[1].width).toBe(0.3);
  expect(items[1].location).toBe("top");
  expect(fitsSurface(items[1], 1.4, 0.7)).toBeTrue();
  expect(items[2].location).toBe("inside");
  expect(existing.x).toBe(0);
  expect(new Set(items.map(item => item.id)).size).toBe(3);
});

test("agent snapshot omits room layout, transforms and GLB references without mutating the original", () => {
  const desk = createFurniture("desk", 4, 5);
  desk.angle = 1;
  desk.modelId = "a".repeat(32);
  desk.belongings = [{ ...addFromPreset("book", [], 1, 1), modelId: desk.modelId, photoIds: ["b".repeat(32)] }];
  const snapshot = agentSnapshot("test", desk);
  expect(snapshot.rooms).toHaveLength(0);
  expect(snapshot.walls).toHaveLength(0);
  expect(snapshot.furniture).toHaveLength(1);
  expect(snapshot.furniture[0]).toMatchObject({ x: 0, z: 0, angle: 0 });
  expect(JSON.stringify(snapshot)).not.toContain("modelId");
  expect(snapshot.furniture[0].belongings?.[0].photoIds).toEqual(["b".repeat(32)]);
  expect(desk.x).toBe(4);
  const restored = normalizeApartmentMap({ ...snapshot, furniture: [desk] })!;
  expect(restored.furniture[0].modelId).toBe(desk.modelId);
  expect(restored.furniture[0].belongings?.[0].modelId).toBe(desk.modelId);
});
