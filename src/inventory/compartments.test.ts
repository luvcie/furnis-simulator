import { expect, test } from "bun:test";
import { createBlankMap, normalizeApartmentMap, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import { exportApartmentFile, importApartmentFile } from "../photos/backup.ts";
import { formatVolume, inventoryIndex, locationLabel, removeCompartment, storageUsage } from "./compartments.ts";
import { layoutBase, reviewLayout } from "./organization.ts";
import { placeInSpace } from "./presets.ts";
import { fitsSurface, surfaceCoverage } from "../maps/belongings.ts";
import { agentSnapshot } from "./suggestions.ts";

const drawer = { id: "left", label: "Left drawer", width: 0.4, depth: 0.2, height: 0.1 };
const shelf = { ...drawer, id: "shelf", label: "Shelf" };
const box: Belonging = {
  id: "box", label: "Charger", kind: "box", location: "inside", compartmentId: drawer.id,
  width: 0.2, depth: 0.4, height: 0.1, x: 0, z: 0, angle: 0, color: "#667788",
};
function desk(...belongings: Belonging[]): MapFurnitureItem {
  return { id: "desk", kind: "desk", x: 1, z: 1, angle: 0, compartments: [{ ...drawer }, { ...shelf }], belongings };
}

test("plain backups retain storage measurements and item assignments", async () => {
  const map = createBlankMap();
  map.furniture.push(desk(box));
  const file = await exportApartmentFile(map, false, false);
  const restored = await importApartmentFile(new File([file], "apt.json"));
  expect(restored.furniture[0].compartments).toEqual([drawer, shelf]);
  expect(restored.furniture[0].belongings![0].compartmentId).toBe(drawer.id);
});

test("invalid storage never drops belongings or attaches an unrelated space", () => {
  const raw = { walls: [], furniture: [{ ...desk(box, { ...box, id: "two", compartmentId: "bad" },
    { ...box, id: "three", location: "top" }), compartments: [drawer, drawer, null,
      { ...drawer, id: "bad", depth: -1 }, { ...drawer, id: "bad", height: "10" }] }] };
  const piece = normalizeApartmentMap(raw)!.furniture[0];
  expect(piece.compartments).toEqual([drawer]);
  expect(piece.belongings!.map(item => locationLabel(piece, item))).toEqual(["Left drawer", "Inside", "On top"]);
  removeCompartment(piece, drawer.id);
  expect(piece.belongings!.map(item => item.location)).toEqual(["inside", "inside", "top"]);
  expect(piece.belongings!.every(item => !item.compartmentId)).toBeTrue();
  const legacy = normalizeApartmentMap({ walls: [], furniture: [{ ...desk(box), compartments: undefined }] })!;
  expect(locationLabel(legacy.furniture[0], legacy.furniture[0].belongings![0])).toBe("Inside");
});

test("capacity counts assigned boxes, allows a quarter turn and flags excessive height or volume", () => {
  const [full, empty] = storageUsage(desk(box, { ...box, id: "loose", compartmentId: undefined }));
  expect(full).toMatchObject({ count: 1, freeLiters: 0, oversized: 0, overCapacity: false });
  expect(empty.freeLiters).toBeCloseTo(8);
  expect(storageUsage(desk(box, { ...box, id: "second" }))[0].overCapacity).toBeTrue();
  const tall = { ...box, height: 0.2, width: 0.05 };
  expect(storageUsage(desk(tall))[0]).toMatchObject({ oversized: 1, overCapacity: false });
  expect(formatVolume(28.316846592, "imperial")).toBe("1 ft³");
  expect(formatVolume(8, "metric")).toBe("8 L");
});

test("search distinguishes equal names by room, furniture and storage space", () => {
  const map = createBlankMap();
  map.rooms.push({ id: "study", name: "Study", floor: "oak", points: [[0, 0], [2, 0], [2, 2], [0, 2]] });
  map.furniture.push(desk(box), { ...desk({ ...box, compartmentId: shelf.id }), x: 5, id: "cabinet", label: "Cabinet" });
  const results = inventoryIndex(map);
  expect(results.map(entry => entry.where)).toEqual(["Study › Desk › Left drawer", "Cabinet › Shelf"]);
  expect(results[0].text).toContain("charger study");
  expect(results[1].piece.id).toBe("cabinet");
});

test("layout review checks final contents for swaps and detects changed assignments or dimensions", () => {
  const piece = desk(box, { ...box, id: "other", compartmentId: shelf.id });
  const fromExport = normalizeApartmentMap(agentSnapshot("home", piece))!.furniture[0];
  const move = { id: box.id, location: "inside", compartmentId: shelf.id, reason: "Group chargers" };
  const file = { version: 1, apartmentId: "home", furnitureId: piece.id, base: layoutBase(fromExport), moves: [move] };
  const review = (moves: object[]) => reviewLayout({ ...file, moves }, "home", piece);
  expect(() => review([move])).toThrow("over capacity");
  expect(() => review([{ ...move, compartmentId: "missing" }])).toThrow("Unknown storage");
  const swap = review([move, { ...move, id: "other", compartmentId: drawer.id }]);
  expect(swap.items.map(item => item.compartmentId)).toEqual([shelf.id, drawer.id]);
  expect(review([{ ...move, location: "top", x: 0, z: 0, angle: 0 }]).items[0].compartmentId).toBeUndefined();
  expect(() => reviewLayout(file, "home", { ...piece, belongings: swap.items })).toThrow("changed");
  piece.compartments![1].height = 0.08;
  expect(() => review([move])).toThrow("changed");
  file.base = layoutBase(piece);
  expect(() => review([move])).toThrow("too large");
});

test("import rejects reserved and duplicate names after trimming and truncation without losing items", () => {
  const long = "A".repeat(80);
  const labels = ["  Left drawer ", "LEFT DRAWER", " inside ", "On TOP", long + "1", long + "2"];
  const compartments = labels.map((label, index) => ({ ...drawer, label, id: String(index) }));
  const belongings = compartments.map(({ id }) => ({ ...box, id, compartmentId: id }));
  const piece = normalizeApartmentMap({ walls: [], furniture: [{ ...desk(...belongings), compartments }] })!.furniture[0];
  expect(piece.compartments?.map(space => space.label)).toEqual(["Left drawer", long]);
  expect(piece.belongings?.map(item => locationLabel(piece, item))).toEqual([
    "Left drawer", "Inside", "Inside", "Inside", long, "Inside",
  ]);
});

test("storage-only layouts allow exact fits despite rounding and reject real overflow or top moves", () => {
  const exact = 0.1 + 0.2;
  const piece = { ...desk({ ...box, compartmentId: undefined, width: exact, depth: exact, height: exact }),
    kind: "opal", compartments: [{ ...drawer, width: 0.3, depth: 0.3, height: 0.3 }] };
  const propose = (move: object) => reviewLayout({
    version: 1, apartmentId: "home", furnitureId: piece.id, base: layoutBase(piece),
    moves: [{ id: box.id, reason: "Put away", ...move }],
  }, "home", piece);
  const inside = { location: "inside", compartmentId: drawer.id };
  expect(propose(inside).items[0].compartmentId).toBe(drawer.id);
  expect(() => propose({ location: "top", x: 0, z: 0, angle: 0 })).toThrow("Invalid location");
  piece.belongings![0].height += 0.001;
  expect(() => propose(inside)).toThrow("too large");
});

test("a drawer uses its own floor, fits a rotated item and preserves its position through backup", async () => {
  const piece = desk({ ...box, location: "top", compartmentId: undefined, x: -0.5 });
  const item = piece.belongings![0];
  expect(placeInSpace(item, drawer, piece.belongings!)).toBeTrue();
  expect(item.angle).toBeCloseTo(Math.PI / 2);
  expect(fitsSurface(item, drawer.width, drawer.depth)).toBeTrue();
  expect(surfaceCoverage([item], 1, 1)).toBe(0);
  expect(surfaceCoverage([item], drawer.width, drawer.depth, false, drawer.id)).toBeCloseTo(1);
  const map = createBlankMap();
  piece.compartments![0].opening = "top";
  piece.compartments![1].opening = "front";
  piece.belongings!.push({ ...box, width: 0.1, depth: 0.1, x: -0.1, z: 0.04, id: "two", compartmentId: shelf.id });
  map.furniture.push(piece);
  const backup = await exportApartmentFile(map, false, false);
  const restored = await importApartmentFile(new File([backup], "apartment.json"));
  expect(restored.furniture[0].compartments).toEqual(piece.compartments);
  expect(restored.furniture[0].belongings![1]).toMatchObject({ x: -0.1, z: 0.04, compartmentId: shelf.id });
  expect(restored.furniture[0].belongings![0].angle).toBeCloseTo(Math.PI / 2);
});

test("storage proposals respect explicit coordinates, reserved spots and compartment walls", () => {
  const small = { ...box, width: 0.08, depth: 0.08, height: 0.03 };
  const piece = desk(small, { ...small, id: "second", compartmentId: shelf.id });
  const store = { location: "inside", compartmentId: drawer.id, reason: "Keep both chargers together." };
  const auto = { ...store, id: "second" };
  const fixed = { ...store, id: "box", x: 0, z: 0, angle: Math.PI / 2 };
  const review = (...moves: object[]) => reviewLayout({
    version: 1, apartmentId: "home", furnitureId: piece.id, base: layoutBase(piece), moves,
  }, "home", piece);
  const result = review(auto, fixed);
  expect(result.items[0]).toMatchObject({ x: 0, z: 0, angle: Math.PI / 2 });
  expect(Math.abs(result.items[1].x)).toBeGreaterThanOrEqual(0.08);
  expect(piece.belongings![1].compartmentId).toBe(shelf.id);
  expect(() => review({ ...auto, x: 0 })).toThrow("Specify x");
  expect(() => review({ ...fixed, x: 0.21 })).toThrow("outside");
  expect(() => review({ ...fixed, compartmentId: undefined })).toThrow("measured space");
  expect(() => review({ ...fixed, id: "second" })).toThrow("overlap");
  expect(() => review({ ...fixed, angle: Infinity })).toThrow("angle");
  expect(review({ ...fixed, id: "second", x: 0.14 }).items[1].x).toBe(0.14);
});

test("two exact fits use opposite halves of one drawer and ignore the nearby shelf", () => {
  const first = { ...box, width: 0.2, depth: 0.2 };
  const second = { ...first, id: "two" };
  const nearby = { ...first, id: "nearby", compartmentId: shelf.id, x: -0.1 };
  expect(placeInSpace(first, drawer, [nearby])).toBeTrue();
  expect(placeInSpace(second, drawer, [first, nearby])).toBeTrue();
  expect([first.x, second.x]).toEqual([-0.1, 0.1]);
});
