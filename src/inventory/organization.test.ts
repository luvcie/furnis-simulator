import { expect, test } from "bun:test";
import { fitsSurface, furnitureSurface } from "../maps/belongings.ts";
import { normalizeApartmentMap, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import { analyzeApartment, analyzePiece, clearFront, layoutBase, reviewLayout } from "./organization.ts";
import { addFromPreset } from "./presets.ts";
import { agentSnapshot } from "./suggestions.ts";

function desk(...belongings: Belonging[]): MapFurnitureItem {
  return { id: "desk", kind: "desk", width: 1, depth: 1, x: 0, z: 0, angle: 0, belongings };
}
const book = { ...addFromPreset("book", [], 1, 1), id: "book", width: 0.5, depth: 0.5 };
const mug = { ...addFromPreset("mug", [], 1, 1), id: "mug", photoIds: ["a".repeat(32)], modelId: "b".repeat(32) };
const stored = { ...mug, id: "extra", location: "inside" as const };

test("apartment coverage weights recorded surfaces by area and counts overlaps only once", () => {
  const small = desk(book, mug, stored);
  const large = { ...desk(book), id: "large", width: 2, depth: 2 };
  const lamp = { ...desk(stored), kind: "opal" };
  const summary = analyzeApartment([large, lamp, desk(), small]);
  expect(summary.pieces).toHaveLength(3);
  expect(summary.pieces[0]).toMatchObject({ piece: small, coverage: 0.25, overlaps: 1, front: 0.25 });
  expect(summary).toMatchObject({ area: 5, coverage: 0.1, onTop: 3, inside: 2 });
  expect(analyzePiece({ ...small, kind: "drum" }).area).toBeCloseTo(Math.PI / 4);
  expect(analyzeApartment([lamp]).coverage).toBe(0);
});

test("rotated footprints can share a bounding box or touch without overlapping", () => {
  const first = { ...book, angle: Math.PI / 4, depth: 0.1 };
  const second = { ...first, id: "second", x: 0.1 * Math.SQRT2 };
  expect(analyzePiece(desk(first, second)).overlaps).toBe(0);
  expect(analyzePiece(desk(first, { ...second, x: 0.12 })).overlaps).toBe(1);
});

test("local suggestions clear the front without hiding, dropping or modifying the source items", () => {
  for (const kind of ["desk", "drum"]) {
    const piece = { ...desk(mug, { ...book, width: 0.18, depth: 0.2, angle: 0.3 }, stored), kind };
    const source = structuredClone(piece);
    const items = clearFront(piece)!;
    const { width, depth, round } = furnitureSurface(piece);
    expect(piece).toEqual(source);
    expect(items[2]).toEqual(stored);
    expect(items[0]).toMatchObject({ id: mug.id, photoIds: mug.photoIds, modelId: mug.modelId });
    expect(items.every(item => fitsSurface(item, width, depth, round))).toBeTrue();
    expect(analyzePiece(piece, items).overlaps).toBe(0);
    expect(analyzePiece(piece, items).front).toBeGreaterThan(analyzePiece(piece).front);
  }
  expect(clearFront(desk(stored))).toBeUndefined();
  expect(clearFront(desk(book, { ...book, id: "big", width: 0.9, depth: 0.9 }))).toBeUndefined();
});

test("an agent can move existing items only and its layout must match the current inventory", () => {
  const piece = desk(book, mug);
  const fromExport = normalizeApartmentMap(agentSnapshot("home", piece))!.furniture[0];
  const move = { id: "mug", location: "inside", reason: "Keep it with the other mugs." };
  const file = { version: 1, apartmentId: "home", furnitureId: "desk", base: layoutBase(fromExport), moves: [move] };
  const preview = reviewLayout({ ...file, moves: [{ ...move, modelId: "other", label: "other", photoIds: [] }] }, "home", piece);
  expect(preview.items).toEqual([book, { ...mug, location: "inside" }]);
  expect(piece.belongings).toEqual([book, mug]);
  expect(() => reviewLayout(file, "other", piece)).toThrow();
  for (const changed of [{ id: "other" }, { depth: 2 }, { belongings: [book] }, { belongings: [book, { ...mug, x: 0.4 }] }]) {
    expect(() => reviewLayout(file, "home", { ...piece, ...changed })).toThrow();
  }
  const top = { ...move, location: "top", angle: 0, x: 0, z: 0 };
  for (const moves of [[], [null], [move, move], [{ ...move, id: "other" }], [{ ...move, reason: " " }],
    [top], [{ ...top, x: 0.5 }], [{ ...top, z: NaN }], [{ ...top, x: "0" }], [{ ...top, angle: 7 }]]) {
    expect(() => reviewLayout({ ...file, moves }, "home", piece)).toThrow();
  }
  const round = { ...desk(mug), kind: "drum" };
  expect(() => reviewLayout({ ...file, base: layoutBase(round), moves: [{ ...top, x: 0.4, z: 0.4 }] }, "home", round)).toThrow();
});

test("a full inventory can be packed and its proposed positions validated in one batch", () => {
  const piece = desk(...Array.from({ length: 250 }, (_, i) => ({ ...mug, id: String(i), width: 0.04, depth: 0.04 })));
  const items = clearFront(piece)!;
  const moves = items.map(({ id, location, x, z, angle }) => ({ id, location, x, z, angle, reason: "Group mugs together." }));
  const file = { version: 1, apartmentId: "home", furnitureId: "desk", base: layoutBase(piece), moves };
  expect(reviewLayout(file, "home", piece).items).toEqual(items);
});
