import { expect, test } from "bun:test";
import { furnitureCatalog } from "../../../design/catalog.ts";
import { createDefaultLayout } from "./default-layouts.ts";
import { finishPalettes, layoutPresets } from "../../../design/finishes.ts";

test("each preset uses a known palette and catalog items with unique IDs", () => {
  for (const { id, paletteId } of layoutPresets) {
    const layout = createDefaultLayout(id);
    expect(layout.palette).toBe(paletteId);
    expect(finishPalettes[paletteId]).toBeDefined();
    expect(layout.items.length).toBeGreaterThan(0);
    expect(new Set(layout.items.map((item) => item.id)).size).toBe(layout.items.length);
    for (const item of layout.items) {
      expect(furnitureCatalog[item.kind]).toBeDefined();
    }
  }
});

test("moving furniture in a draft cannot change the default layout", () => {
  const expected = createDefaultLayout();
  const draft = createDefaultLayout();
  draft.items[0].x += 1;
  draft.items.pop();
  expect(createDefaultLayout()).toEqual(expected);
});
