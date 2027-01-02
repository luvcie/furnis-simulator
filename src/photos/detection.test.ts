import { expect, test } from "bun:test";
import { parseSuggestions, proposedBelongings } from "../inventory/suggestions.ts";
import { normalizeApartmentMap } from "../maps/schema.ts";
import { estimateFootprint, identify, possibleRepeat, type Detection } from "./detection.ts";

const frame = { left: 0.1, top: 0.2, width: 0.8, height: 0.6 };
const box = { left: 0.2, top: 0.5, width: 0.2, height: 0.1 };

test("only portable objects become candidates and confidence controls preselection", () => {
  expect(identify("person", 0.99)).toBeUndefined();
  expect(identify("dining table", 0.95)).toBeUndefined();
  expect(identify("cell phone", 0.9)).toMatchObject({ label: "Phone", kind: "phone", confidence: "high" });
  expect(identify("cup", 0.4)?.confidence).toBe("low");
  expect(identify("mouse", 0.56)?.kind).toBe("box");
});

test("marked surface gives meter coordinates relative to the center and rejects partial objects", () => {
  const size = estimateFootprint(box, frame, 1.2, 0.6)!;
  expect(size.width).toBeCloseTo(0.3);
  expect(size.depth).toBeCloseTo(0.1);
  expect(size.x).toBeCloseTo(-0.3);
  expect(size.z).toBeCloseTo(0.05);
  expect(estimateFootprint({ ...box, left: 0.05 }, frame, 1.2, 0.6)).toBeUndefined();
  expect(estimateFootprint({ ...box, top: 0.78 }, frame, 1.2, 0.6)).toBeUndefined();
  expect(estimateFootprint(box, { ...frame, width: 0 }, 1.2, 0.6)).toBeUndefined();
});

test("possible repeats compare different photos and preserve separate objects in one view", () => {
  const view = (photo: number, color: string, label = "cup"): Detection =>
    ({ photo, bounds: box, preview: new Blob(), item: { ...identify(label, 0.9)!, color } });
  const first = view(0, "#912322");
  expect(possibleRepeat(view(1, "#842011"), [first])).toBe(first);
  expect(possibleRepeat(view(0, "#912322"), [first])).toBeUndefined();
  expect(possibleRepeat(view(1, "#228899"), [first])).toBeUndefined();
  expect(possibleRepeat(view(1, "#912322", "book"), [first])).toBeUndefined();
});

test("accepted size, material and calibrated storage position survive import without detection metadata", () => {
  const input = { ...identify("book", 0.9), ...estimateFootprint(box, frame, 1.2, 0.6), material: " Paper ", color: "#123456" };
  const proposal = (material: unknown) => parseSuggestions({ version: 1, apartmentId: "apt", furnitureId: "piece",
    items: [{ ...input, material, photoIds: ["unsafe"], preview: "unsafe" }] });
  expect(() => proposal(42)).toThrow("material");
  expect(() => proposal("a".repeat(61))).toThrow("material");
  const drawer = { label: "Drawer", id: "drawer", width: 1.2, depth: 0.6, height: 0.18 };
  const [book] = proposedBelongings(proposal(input.material).items, [], 2, 1, false, drawer);
  expect(book.x).toBeCloseTo(-0.3);
  expect(book.z).toBeCloseTo(0.05);
  expect(book.compartmentId).toBe(drawer.id);
  for (const key of ["photoIds", "preview", "confidence"]) expect(book).not.toHaveProperty(key);
  const restored = normalizeApartmentMap({ walls: [], furniture: [{
    id: "piece", kind: "desk", x: 0, z: 0, compartments: [drawer], belongings: [book],
  }] })!;
  expect(restored.furniture[0].belongings![0]).toMatchObject({ material: "Paper", color: "#123456", compartmentId: "drawer" });
});
