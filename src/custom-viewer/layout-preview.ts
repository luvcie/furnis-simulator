import type { ApartmentMap, Belonging, MapFurnitureItem } from "../maps/schema.ts";

/** Both layouts share the same render objects and model cache. Only the preview copy moves. */
export function createLayoutPreview(map: ApartmentMap, draft: MapFurnitureItem, proposed: Belonging[]) {
  const current = draft.belongings ?? [];
  const items = current.map(item => ({ ...item }));
  const piece = { ...draft, belongings: items };
  const visible = new Set(items.filter((item, index) =>
    item.location === "top" || proposed[index].location === "top"));
  return {
    piece, visible,
    // Load the piece being compared first, even if other furniture exhausts the GLB budget.
    map: { ...map, furniture: [piece, ...map.furniture.filter(item => item.id !== draft.id)] },
    select(layout: "current" | "proposed") {
      const source = layout === "current" ? current : proposed;
      items.forEach((item, index) => {
        const { x, z, angle, location, compartmentId } = source[index];
        Object.assign(item, { x, z, angle, location, compartmentId });
      });
    },
  };
}

export type LayoutPreview = ReturnType<typeof createLayoutPreview>;
