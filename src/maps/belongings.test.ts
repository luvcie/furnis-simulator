import { expect, test } from "bun:test";
import { createFurniture, hitFurniture } from "../map-editor/furniture.ts";
import { attachmentIds, constrainToSurface, fitsSurface, furnitureSurface, surfaceCoverage } from "./belongings.ts";
import { cloneMap, createBlankMap, normalizeApartmentMap, type Belonging } from "./schema.ts";

const item: Belonging = {
  id: "my-book", label: "Paper", kind: "book", location: "top", color: "#834d4e",
  width: 0.4, depth: 0.2, height: 0.02, angle: 0, x: 0, z: 0,
};

test("surface coverage measures the union and skips inside items", () => {
  expect(surfaceCoverage([item, item, { ...item, location: "inside", x: 0.4 }], 1, 1)).toBeCloseTo(0.08, 3);
  expect(surfaceCoverage([item, { ...item, angle: Math.PI / 2 }], 1, 1)).toBeCloseTo(0.12, 3);
  expect(surfaceCoverage([item], 1, 1, true)).toBeCloseTo(0.08 / (Math.PI / 4), 3);
  expect(surfaceCoverage([{ ...item, x: 0.5 }], 1, 1)).toBeCloseTo(0.04, 3);
});

test("rotation, round edges and desk offsets use the same local axes as the renderer", () => {
  const book = { ...item, angle: Math.PI / 2, x: 2, z: -2 };
  constrainToSurface(book, 1, 0.6);
  expect(book.x).toBeCloseTo(0.4);
  expect(book.z).toBeCloseTo(-0.1);
  expect(fitsSurface(book, 1, 1, true)).toBeFalse();
  constrainToSurface(book, 1, 1, true);
  expect(fitsSurface(book, 1, 1, true)).toBeTrue();
  expect(fitsSurface(book, 0.1, 0.1)).toBeFalse();
  const desk = { ...createFurniture("writing", 1, 2), angle: Math.PI / 2, scale: 1.5 };
  const top = furnitureSurface(desk);
  expect(top.depth).toBeCloseTo(0.9);
  const items = [desk, createFurniture("fresco", 1, 2)];
  expect(hitFurniture(items, 1 + top.offsetZ, 2)).toBe(desk);
  expect(hitFurniture(items, 1.39, 2)).toBe(items[1]);
});

test("legacy plans, undo snapshots and imports keep inventory attached to the correct parent", () => {
  const map = createBlankMap();
  const desk = createFurniture("desk", 1, 1);
  map.furniture.push(desk);
  expect(normalizeApartmentMap(map)?.furniture[0].belongings).toBeUndefined();
  desk.belongings = [{ ...item, photoIds: ["a".repeat(32)] }];
  const snapshot = cloneMap(map);
  desk.belongings[0].label = "Changed";
  expect(normalizeApartmentMap(snapshot)?.furniture[0].belongings).toEqual(snapshot.furniture[0].belongings);
  expect(snapshot.furniture[0].belongings?.[0].label).toBe("Paper");
  const imported = normalizeApartmentMap({ ...map, furniture: [desk, { ...desk, belongings: [
    null, { ...item, x: 40, kind: "bad", color: "red", photoIds: [4, "../file"] },
    { ...item, width: 3 },
  ] }] })!;
  const [first, second] = imported.furniture;
  expect(first.id).not.toBe(second.id);
  const [left, right] = second.belongings!;
  expect(left.id).not.toBe(right.id);
  expect(left.kind).toBe("box");
  expect(left.x).toBeCloseTo(0.5);
  expect(left.photoIds).toEqual([]);
  expect(right.location).toBe("inside");
});

test("an editor tracks only attachments it opened, imported or uploaded", () => {
  const map = createBlankMap();
  const desk = createFurniture("desk", 1, 1);
  desk.photoIds = ["original"];
  map.furniture.push(desk);
  const first = attachmentIds(map);
  const other = attachmentIds(map);
  first.photos.add("draft");
  first.models.add("draft model");
  desk.belongings = [{ ...item, photoIds: ["imported"], modelId: "imported model" }];
  attachmentIds(map, first);
  expect([...first.photos]).toEqual(["original", "draft", "imported"]);
  expect([...first.models]).toEqual(["draft model", "imported model"]);
  expect([...other.photos]).toEqual(["original"]);
  expect(other.models.size).toBe(0);
});

test("lamps and plants keep imported belongings off unsupported surfaces", () => {
  const map = createBlankMap();
  for (const kind of ["shade", "olive", "desk"]) {
    map.furniture.push({ ...createFurniture(kind, 1, 1), belongings: [{ ...item, width: 0.1 }] });
  }
  const pieces = normalizeApartmentMap(map)!.furniture;
  expect(pieces.map(piece => furnitureSurface(piece).supportsTop)).toEqual([false, false, true]);
  expect(pieces.map(piece => piece.belongings![0].location)).toEqual(["inside", "inside", "top"]);
});
