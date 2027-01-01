import { expect, test } from "bun:test";
import { fitsSurface } from "../maps/belongings.ts";
import type { Belonging } from "../maps/schema.ts";
import { addFromPreset, presets } from "./presets.ts";

test("desk presets fit independently and never mutate existing belongings", () => {
  const items: Belonging[] = [];
  for (const kind of Object.keys(presets) as Belonging["kind"][]) {
    const next = addFromPreset(kind, items, 1.4, 0.7);
    expect(next.location).toBe("top");
    expect(fitsSurface(next, 1.4, 0.7)).toBe(true);
    for (const previous of items) {
      expect(Math.abs(next.x - previous.x) >= (next.width + previous.width) / 2 ||
        Math.abs(next.z - previous.z) >= (next.depth + previous.depth) / 2).toBe(true);
    }
    items.push(next);
  }
  expect(new Set(items.map(item => item.id)).size).toBe(items.length);
  expect(items[0].x).toBe(0);
  expect(items[0].z).toBe(0);
});

test("small, occupied and round surfaces avoid unsupported placements", () => {
  const laptop = addFromPreset("laptop", [], 0.32, 0.22);
  expect(addFromPreset("book", [laptop], 0.32, 0.22).location).toBe("inside");
  expect(addFromPreset("mug", [{ ...laptop, location: "inside" }], 0.32, 0.22).location).toBe("top");
  expect(addFromPreset("laptop", [], 0.32, 0.32, true).location).toBe("inside");
  const mug = addFromPreset("mug", [{ ...laptop, angle: Math.PI / 2 }], 0.6, 0.6, true);
  expect(mug.location).toBe("top");
  expect(fitsSurface(mug, 0.6, 0.6, true)).toBe(true);
  expect(Math.abs(mug.x) >= (laptop.depth + mug.width) / 2 ||
    Math.abs(mug.z) >= (laptop.width + mug.depth) / 2).toBe(true);
});
