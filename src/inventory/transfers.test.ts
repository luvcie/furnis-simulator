import { expect, test } from "bun:test";
import { fitsSurface } from "../maps/belongings.ts";
import { createBlankMap, MAX_BELONGINGS_PER_PIECE, normalizeApartmentMap, type Belonging } from "../maps/schema.ts";
import { inventoryIndex } from "./compartments.ts";
import { furnitureChoices, inventoryDraft, placeTransfer, reviewTransfers, transferBase } from "./transfers.ts";

const item: Belonging = {
  id: "charger", kind: "box", label: "Charger", location: "inside", compartmentId: "drawer",
  x: 0, z: 0, angle: 0, width: 0.1, depth: 0.2, height: 0.04, color: "#ccbb88",
  photoIds: ["a".repeat(32)], modelId: "b".repeat(32),
};
function home() {
  const map = createBlankMap();
  map.rooms.push({ id: "room", name: "Study", floor: "oak", points: [[0, 0], [3, 0], [3, 3], [0, 3]] });
  const drawer = { id: "drawer", label: "Cables", width: 0.1, depth: 0.2, height: 0.04 };
  map.furniture.push(
    { kind: "desk", id: "left", x: 1, z: 1, angle: 0, compartments: [drawer], belongings: [structuredClone(item)] },
    { kind: "desk", id: "right", x: 2, z: 1, angle: 0, compartments: [{ ...drawer, width: 0.2, depth: 0.1 }] },
    { kind: "opal", id: "lamp", x: 5, z: 4, angle: 0 },
  );
  return map;
}

test("multiple draft moves preserve attachments and switch to local coordinates without editing the saved plan", () => {
  const original = home();
  const saved = structuredClone(original);
  const draft = inventoryDraft(original);
  draft.edit("left").belongings![0].label = "Blue charger";
  const moved = draft.move("left", item.id, "right", { location: "inside", compartmentId: "drawer" });
  expect(moved.angle).toBeCloseTo(Math.PI / 2);
  expect(inventoryIndex(draft.map)[0].where).toBe("Study › Desk › Cables");
  expect(draft.map.furniture[2]).toBe(original.furniture[2]);
  const final = draft.move("right", moved.id, "lamp", { location: "inside" });
  expect(final.compartmentId).toBeUndefined();
  const restored = normalizeApartmentMap(draft.map)!;
  expect(inventoryIndex(restored)).toHaveLength(1);
  expect(restored.furniture[2].belongings![0]).toMatchObject({
    id: item.id, label: "Blue charger", photoIds: item.photoIds, modelId: item.modelId, location: "inside",
  });
  expect(original).toEqual(saved);
});

test("rooms disambiguate furniture, and duplicate local item IDs never replace another belonging", () => {
  const map = home();
  const choices = furnitureChoices(map);
  expect(choices.get("Study")!.map(option => option.label)).toEqual(["Desk (1)", "Desk (2)"]);
  expect(choices.get("Outside named rooms")![0].id).toBe("lamp");
  map.furniture[1].belongings = [{ ...item, label: "Red charger", location: "top", compartmentId: undefined }];
  const draft = inventoryDraft(map);
  const moved = draft.move("left", item.id, "right", { location: "top" });
  expect(moved.id).not.toBe(item.id);
  expect(moved.compartmentId).toBeUndefined();
  expect(fitsSurface(moved, 1.4, 0.7)).toBeTrue();
  expect(Math.abs(moved.x) >= item.width || Math.abs(moved.z) >= item.depth).toBeTrue();
  expect(draft.map.furniture[1].belongings!.map(entry => entry.label)).toEqual(["Red charger", "Charger"]);
});

test("a failed transfer leaves both inventories intact", () => {
  const map = home();
  const draft = inventoryDraft(map);
  expect(() => draft.move("left", item.id, "left", { location: "top" })).toThrow("another");
  expect(() => draft.move("left", item.id, "lamp", { location: "top" })).toThrow("supporting");
  expect(() => draft.move("left", item.id, "right", { location: "inside", compartmentId: "gone" })).toThrow("exist");
  const target = draft.edit("right");
  const inside = { location: "inside" as const, compartmentId: "drawer" };
  expect(() => placeTransfer({ ...item, height: 0.2 }, target, inside)).toThrow("taller");
  expect(() => placeTransfer({ ...item, width: 1 }, target, inside)).toThrow("free spot");
  expect(draft.map).toEqual(map);
  const crowded = { ...target, belongings: [{ ...item, id: "too-tall", x: 0.075, width: 0.05, depth: 0.05, height: 0.5 }] };
  expect(() => placeTransfer({ ...item, width: 0.05, depth: 0.05 }, crowded, inside)).toThrow("volume");
  target.belongings = Array.from({ length: MAX_BELONGINGS_PER_PIECE }, (_, i) => ({ ...item, id: String(i) }));
  expect(() => draft.move("left", item.id, "right", { location: "inside" })).toThrow("250");
  expect(draft.edit("left").belongings).toEqual([item]);
});

test("a proposal can swap full drawers, with stale, duplicate and partial proposals rejected as a unit", () => {
  const map = home();
  map.furniture[1].belongings = [{ ...item, id: "other", label: "Cable", angle: Math.PI / 2 }];
  const original = structuredClone(map);
  const move = { fromId: "left", toId: "right", itemId: item.id, location: "inside" as const, compartmentId: "drawer", reason: "Near the laptop" };
  const reverse = { ...move, fromId: "right", toId: "left", itemId: "other" };
  const moves = [move, reverse];
  const proposal = { version: 1, apartmentId: map.id, base: transferBase(map, moves), moves };
  const reviewed = reviewTransfers(map, proposal);
  expect(reviewed.map.furniture.slice(0, 2).map(piece => piece.belongings![0].label)).toEqual(["Cable", "Charger"]);
  expect(() => reviewTransfers(map, { ...proposal, moves: [move] })).toThrow("free spot");
  expect(() => reviewTransfers(map, { ...proposal, moves: [move, move] })).toThrow("repeated");
  expect(() => reviewTransfers(map, { ...proposal, apartmentId: "unrelated" })).toThrow("another apartment");
  expect(() => reviewTransfers(map, { ...proposal, moves: [null] })).toThrow("Invalid move");
  expect(map).toEqual(original);
  map.furniture[0].belongings![0].width *= 0.5;
  expect(() => reviewTransfers(map, proposal)).toThrow("changed");
});
