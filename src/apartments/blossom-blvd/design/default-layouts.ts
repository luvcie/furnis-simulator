import { wallPlacement } from "../scene/coordinates.ts";
import { layoutPresets } from "../../../design/finishes.ts";

export interface LayoutItem {
  id: string;
  kind: string;
  x: number;
  z: number;
  a: number;
  scale: number;
  color: string | null;
  style?: string;
  image?: string;
  site?: number;
  offset?: number;
  y?: number;
}

export interface LayoutDesign {
  key: string;
  palette: string;
  paint?: string;
  items: LayoutItem[];
}

const degreesToRadians = Math.PI / 180;

function floorItem(
  id: string,
  kind: string,
  x: number,
  z: number,
  degrees = 0,
  scale = 1,
  color: string | null = null,
): LayoutItem {
  return { id, kind, x, z, a: degrees * degreesToRadians, scale, color };
}

function wallItem(
  id: string,
  kind: string,
  site: number,
  offset = 0,
  height = 1.6,
  scale = 1,
  color: string | null = null,
): LayoutItem {
  return { id, kind, scale, color, ...wallPlacement(site, offset, height) };
}

const defaultFurniture: Record<string, LayoutItem[]> = {
  original: [
    floorItem("loungeRug", "fresco", 1.89, 5.713, 0, 1.032),
    floorItem("couch", "chaise", 1.814, 4.344),
    floorItem("coffee", "drum", 2.045, 5.604),
    floorItem("arm", "sling", 0.938, 6.708, 145),
    floorItem("fern", "plinth", 0.396, 6.14),
    wallItem("field", "horizon", 0, -0.09, 1.687, 1.091),
    floorItem("dining", "bistro", 1.174, 9.866),
    floorItem("primaryRug", "fresco", 6.64, 9.371, 90, 0.968),
    floorItem("bed", "linen", 7.039, 9.465, -90),
    floorItem("sideA", "glass", 7.908, 8.333, -90),
    floorItem("sideB", "glass", 7.908, 10.597, -90),
    wallItem("cameo", "profile", 6, -0.985, 1.339, 0.804),
    wallItem("painting", "leaves", 6, 1.491, 1.385, 0.472),
    floorItem("guestRug", "pale", 1.809, 1.968, 0, 0.891),
    floorItem("guestBed", "double", 1.836, 1.169),
    floorItem("guestLeft", "glass", 0.695, 0.248),
    floorItem("guestRight", "reed", 2.957, 0.231),
    floorItem("credenza", "sideboard", 2.016, 3.39, 180),
    wallItem("guestArt", "cutouts", 3, 0, 1.91, 0.89),
    wallItem("guestPrint", "coast", 5, 0.154, 1.476, 0.815),
    wallItem("entryCanvas", "coast", 9, 0.005, 1.587, 0.96),
  ],
  minimal: [
    floorItem("loungeRug", "pale", 1.896, 5.884, 90, 0.992),
    floorItem("couch", "cloud", 1.177, 5.86, 90),
    floorItem("coffee", "block", 2.34, 5.96, 90),
    floorItem("fern", "olive", 0.47, 7.057),
    wallItem("canvas", "cutouts", 0, 0, 1.62, 1.34, "#aa7555"),
    floorItem("dining", "bistro", 1.064, 9.866, 19),
    floorItem("windowplant", "olive", 0.224, 8.649, 32, 0.731),
    floorItem("primaryRug", "pale", 6.64, 9.371, 90, 0.968),
    floorItem("bed", "platform", 6.291, 9.33, 90),
    floorItem("sideA", "oak", 5.429, 8.17, 90),
    floorItem("sideB", "reed", 5.429, 10.479, 90),
    wallItem("painting", "leaves", 6, -0.048, 1.601, 1.139),
    floorItem("guestRug", "pale", 1.809, 1.968, 0, 0.891),
    floorItem("guestBed", "single", 1.126, 1.108),
    floorItem("guestRight", "reed", 1.991, 0.231),
    floorItem("writing", "writing", 2.24, 3.327, 180, 0.917),
    wallItem("guestArt", "coast", 3, -0.698, 1.91, 0.89),
    wallItem("entryCanvas", "arcs", 9, 0.005, 1.587, 0.96),
  ],
  maximal: [
    floorItem("loungeRug", "spice", 1.926, 5.803, 0, 1.19),
    floorItem("couch", "velvet", 1.838, 4.44),
    floorItem("coffee", "nest", 1.944, 5.772, -11),
    floorItem("arm", "club", 0.869, 6.716, 141),
    floorItem("club2", "club", 2.81, 6.884, -135, 0.985, "#d89a38"),
    floorItem("fern", "olive", 0.324, 5.579),
    floorItem("lamp", "opal", 3.395, 4.147),
    wallItem("gallery1", "arcs", 0, -0.942, 1.77, 0.94),
    wallItem("gallery2", "still", 0, -0.169, 1.66, 1.22),
    wallItem("gallery3", "leaves", 0, 0.525, 1.966, 0.796),
    wallItem("gallery4", "coast", 0, 1.081, 1.686, 0.81),
    wallItem("gallery5", "cutouts", 0, 0.513, 1.37, 0.552),
    wallItem("gallery6", "profile", 0, -0.96, 1.19, 0.406),
    wallItem("canvas", "mural", 1, 0, 1.63, 1.21),
    floorItem("dining", "tulip", 1.004, 9.866, 45, 0.943),
    wallItem("diningArt", "still", 12, 0.026, 1.71, 0.885),
    floorItem("primaryRug", "spice", 6.64, 9.371, 90, 0.968),
    floorItem("bed", "scallop", 7.039, 9.465, -90),
    floorItem("sideA", "oak", 7.908, 8.333, -90),
    floorItem("sideB", "glass", 7.908, 10.597, -90),
    wallItem("triptych-1", "arcs", 6, -0.529, 1.994, 0.985),
    wallItem("triptych0", "mural", 6, 0.245, 1.994, 0.985),
    wallItem("triptych1", "arcs", 6, 1.0190000000000001, 1.994, 0.985),
    wallItem("windowArt", "still", 7, 0, 1.704, 1.035),
    floorItem("guestRug", "loop", 1.809, 1.968, 0, 0.891),
    floorItem("guestBed", "scallop", 1.733, 1.169),
    floorItem("guestLeft", "oak", 0.645, 0.248, 0, 0.864),
    floorItem("guestRight", "reed", 2.869, 0.231),
    floorItem("credenza", "shelf", 2.016, 3.39, 180),
    wallItem("guestArt", "still", 3, -0.107, 1.991, 0.89),
    floorItem("guestTree", "olive", 1.219, 3.409, 0, 0.795),
    wallItem("entryCanvas", "still", 9, 0.005, 1.587, 0.96),
    wallItem("hallflower", "arcs", 10, -0.071, 1.594, 1.16),
    wallItem("foyer", "coast", 14, 0.185, 1.623, 0.74),
  ],
  modern: [
    floorItem("loungeRug", "loop", 1.78, 5.821, -4, 1.016),
    floorItem("couch", "teak", 1.929, 4.39),
    floorItem("arm", "leather", 0.734, 5.94, 86),
    floorItem("coffee", "low", 2.241, 5.69, -9),
    floorItem("lamp", "shade", 0.463, 4.362),
    floorItem("fern", "azalea", 0.547, 7.064),
    wallItem("canvas", "arcs", 0, -0.317, 1.67, 1.18),
    wallItem("canvas2", "coast", 0, 0.522, 1.664, 1.18),
    floorItem("dining", "refectory", 1.021, 9.781, 90),
    wallItem("diningArt", "cutouts", 12, 0.026, 1.71, 0.885),
    floorItem("primaryRug", "loop", 6.64, 9.371, 90, 0.968),
    floorItem("bed", "platform", 7.039, 9.465, -90),
    floorItem("sideA", "oak", 7.908, 8.333, -90),
    floorItem("sideB", "reed", 7.908, 10.597, -90),
    wallItem("painting", "cutouts", 6, 0.245, 1.842, 1.179),
    floorItem("guestRug", "fresco", 1.809, 1.968, 0, 0.891),
    floorItem("guestBed", "double", 1.836, 1.169),
    floorItem("guestLeft", "oak", 0.695, 0.248),
    floorItem("guestRight", "reed", 2.957, 0.231),
    floorItem("credenza", "sideboard", 2.016, 3.39, 180),
    wallItem("guestArt", "cutouts", 3, 0, 1.91, 0.89),
    wallItem("guestPrint", "profile", 5, 0.154, 1.476, 0.815),
    wallItem("entryCanvas", "cutouts", 9, 0.005, 1.587, 0.96),
  ],
  office: [
    floorItem("loungeRug", "pale", 1.832, 5.587, 0, 1.026),
    floorItem("couch", "cloud", 1.895, 4.372),
    floorItem("arm", "sling", 2.919, 6.81, -137),
    floorItem("coffee", "low", 1.77, 5.807),
    floorItem("fern", "plinth", 0.393, 4.46),
    floorItem("lamp", "opal", 3.482, 4.149),
    wallItem("canvas", "coast", 0, -0.058, 1.71, 1.28),
    floorItem("dining", "tulip", 1.012, 9.866, 45, 0.943),
    floorItem("windowplant", "olive", 0.224, 8.649, 32, 0.731),
    floorItem("primaryRug", "pale", 6.64, 9.371, 90, 0.968),
    floorItem("bed", "double", 6.291, 9.33, 90),
    floorItem("sideA", "oak", 5.429, 8.17, 90),
    floorItem("sideB", "reed", 5.429, 10.479, 90),
    wallItem("painting", "coast", 6, -0.048, 1.601, 1.139),
    floorItem("officeRug", "pale", 1.88, 1.92, 0, 0.799),
    floorItem("workspace", "work", 0.426, 1.787, 90),
    floorItem("shelving", "shelf", 1.945, 0.266),
    floorItem("lounge", "leather", 1.974, 3.024, -146, 0.927),
    floorItem("reader", "shade", 1.262, 3.263),
    floorItem("officeFern", "azalea", 1.1, 0.383, 0, 0.75),
    wallItem("officeArt", "arcs", 5, 0.186, 1.646, 1.09),
    wallItem("entryCanvas", "leaves", 9, 0.005, 1.587, 0.96),
  ],
};

export function createDefaultLayout(presetId = "original"): LayoutDesign {
  const preset = layoutPresets.find(({ id }) => id === presetId)!;
  return {
    key: presetId,
    palette: preset.paletteId,
    items: defaultFurniture[presetId].map((item) => ({ ...item })),
  };
}
