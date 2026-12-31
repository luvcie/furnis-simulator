import { furnitureCatalog } from "../../../design/catalog.ts";
import { createDefaultLayout, type LayoutDesign, type LayoutItem } from "./default-layouts.ts";
import { finishPalettes, layoutPresets } from "../../../design/finishes.ts";
import { wallPlacement } from "../scene/coordinates.ts";
import { isInsideFloor } from "../scene/rooms.ts";
import { wallSites } from "../scene/shell.ts";
import { migrateLegacyLayout } from "./layout-migrations.ts";
import { placementIssue } from "./placement.ts";
import { isPhotoDataUrl } from "./artwork.ts";

export interface SavedLayoutEntry {
  id: string;
  name: string;
  photo: string;
  design: LayoutDesign;
  view?: any;
}

export interface LayoutLibrary {
  key: string;
  drafts: Record<string, LayoutDesign>;
  saved: SavedLayoutEntry[];
}

const layoutStorageKey = "petal-row.2016.residence-12B.v1";
const cloneLayout = (layout: LayoutDesign): LayoutDesign => JSON.parse(JSON.stringify(layout));
function createId(): string {
  return crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
}
const presetLabel = (presetId: string): string =>
  layoutPresets.find((layoutPreset) => layoutPreset.id === presetId)?.label || "Residence";
function isHexColor(color: unknown): color is string {
  return typeof color == "string" && /^#[0-9a-fA-F]{6}$/.test(color);
}
function sanitizeLayout(layout: any): LayoutDesign {
  if (
    !layout ||
    !Object.hasOwn(finishPalettes, layout.palette) ||
    !layoutPresets.some((layoutPreset) => layoutPreset.id === layout.key) ||
    !Array.isArray(layout.items) ||
    layout.items.length > 180
  )
    throw Error("Unknown layout");
  const items: LayoutItem[] = [];
  const seenIds = new Set<string>();
  for (let item of layout.items) {
    if (
      !item ||
      !Object.hasOwn(furnitureCatalog, item.kind) ||
      typeof item.id != "string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(item.id) ||
      seenIds.has(item.id)
    )
      throw Error("Unknown piece");
    if (
      ![item.x, item.z, item.a, item.scale].every(Number.isFinite) ||
      !isInsideFloor(item.x, item.z) ||
      item.scale > 2.4 ||
      item.scale < 0.38 ||
      Math.abs(item.a) > 1e3
    )
      throw Error("Invalid placement");
    const cleanItem: LayoutItem = {
      id: item.id,
      kind: item.kind,
      x: item.x,
      z: item.z,
      a: item.a,
      scale: item.scale,
      color: isHexColor(item.color) ? item.color : null,
    };
    if (typeof item.style === "string" && Object.hasOwn(finishPalettes, item.style)) {
      cleanItem.style = item.style;
    }
    if (furnitureCatalog[item.kind].custom) {
      if (!isPhotoDataUrl(item.image)) throw Error("Unknown artwork");
      cleanItem.image = item.image;
    }
    if (furnitureCatalog[item.kind].wall) {
      if (
        !Number.isInteger(item.site) ||
        !wallSites[item.site] ||
        !Number.isFinite(item.offset) ||
        !Number.isFinite(item.y)
      )
        throw Error("Unknown wall");
      Object.assign(cleanItem, wallPlacement(item.site, item.offset, item.y));
    }
    if (placementIssue(cleanItem, items, true, false)) throw Error("A piece is out of place");
    items.push(cleanItem);
    seenIds.add(cleanItem.id);
  }
  const cleanLayout: LayoutDesign = { key: layout.key, palette: layout.palette, items };
  if (isHexColor(layout.paint)) {
    cleanLayout.paint = layout.paint;
  }
  return cleanLayout;
}
const layoutsMatch = (firstLayout: LayoutDesign, secondLayout: LayoutDesign): boolean =>
  firstLayout.key === secondLayout.key &&
  firstLayout.palette === secondLayout.palette &&
  JSON.stringify(sanitizeLayout(firstLayout)) === JSON.stringify(sanitizeLayout(secondLayout));
const editedCache = new WeakMap<LayoutDesign, boolean>();
function isEditedLayout(layout: LayoutDesign | null | undefined): boolean {
  return layout
    ? (editedCache.has(layout) ||
        editedCache.set(layout, !layoutsMatch(layout, createDefaultLayout(layout.key))),
      editedCache.get(layout)!)
    : false;
}
const designLabel = (layout: LayoutDesign): string =>
  isEditedLayout(layout)
    ? presetLabel(layout.key) + " \xB7 Edited"
    : presetLabel(layout.key) + " \xB7 " + finishPalettes[layout.palette].name;
const storageRevision = 3;
function loadLibrary(): LayoutLibrary {
  const library: LayoutLibrary = { key: "original", drafts: {}, saved: [] };
  try {
    const raw = localStorage.getItem(layoutStorageKey);
    const storedLibrary = raw ? JSON.parse(raw) : null;
    if (storedLibrary) {
      if (layoutPresets.some((layoutPreset) => layoutPreset.id === storedLibrary.key)) {
        library.key = storedLibrary.key;
      }
      for (let { id } of layoutPresets)
        if (storedLibrary.drafts?.[id])
          try {
            const layout = sanitizeLayout(storedLibrary.drafts[id]);
            if (layout.key !== id) continue;
            library.drafts[id] = layout;
            if (!storedLibrary.revision || storedLibrary.revision < storageRevision) {
              library.drafts[id] = sanitizeLayout(migrateLegacyLayout(layout));
            }
          } catch {}
      if (Array.isArray(storedLibrary.saved))
        for (let saved of storedLibrary.saved)
          try {
            const layout = sanitizeLayout(saved.design);
            if (
              typeof saved.name == "string" &&
              typeof saved.id == "string" &&
              /^[-a-z0-9]+$/i.test(saved.id) &&
              /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(saved.photo)
            ) {
              library.saved.push({
                id: saved.id,
                name: saved.name.slice(0, 50),
                photo: saved.photo,
                design: layout,
                view: saved.view,
              });
            }
          } catch {}
    }
  } catch {}
  return library;
}
function saveLibrary(library: LayoutLibrary): boolean {
  try {
    localStorage.setItem(layoutStorageKey, JSON.stringify({ ...library, revision: storageRevision }));
    return true;
  } catch {
    return false;
  }
}

export {
  cloneLayout,
  createId,
  presetLabel,
  sanitizeLayout,
  layoutsMatch,
  isEditedLayout,
  designLabel,
  loadLibrary,
  saveLibrary,
};
