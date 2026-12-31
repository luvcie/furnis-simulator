export type FurnitureForm =
  | "sofa"
  | "armchair"
  | "coffee"
  | "green"
  | "lighting"
  | "rug"
  | "art"
  | "bed"
  | "side"
  | "dining"
  | "desk"
  | "cabinet";

export interface FurnitureCatalogItem {
  readonly kind: string;
  readonly label: string;
  readonly family: string;
  readonly form: FurnitureForm;
  /** Width in meters. */
  readonly w: number;
  /** Depth in meters. */
  readonly d: number;
  /** Optional wall-mounted height in meters. */
  readonly h?: number;
  /** Footprint sub-rectangles as [offsetX, offsetZ, width, depth]. */
  readonly parts?: readonly (readonly [number, number, number, number])[];
  readonly round?: boolean;
  readonly flat?: boolean;
  readonly wall?: boolean;
  readonly custom?: boolean;
}

// w, d, and h are dimensions in meters. Footprint parts use [x, z, width, depth].
const furnitureItems: readonly FurnitureCatalogItem[] = [
  {
    kind: "chaise",
    label: "Linen sectional",
    family: "Sofas",
    form: "sofa",
    w: 2.82,
    d: 0.97,
    parts: [
      [0, 0, 2.82, 0.97],
      [-0.84, 0.796, 0.895, 0.704],
    ],
  },
  { kind: "cloud", label: "Cloud sofa", family: "Sofas", form: "sofa", w: 2.48, d: 0.97 },
  { kind: "velvet", label: "Fluted sofa", family: "Sofas", form: "sofa", w: 2.37, d: 0.97 },
  { kind: "teak", label: "Teak sofa", family: "Sofas", form: "sofa", w: 2.28, d: 0.97 },
  { kind: "sling", label: "Brass lounge chair", family: "Chairs", form: "armchair", w: 0.71, d: 0.74 },
  { kind: "club", label: "Channel chair", family: "Chairs", form: "armchair", w: 0.868, d: 0.868, round: true },
  { kind: "leather", label: "Wood lounge chair", family: "Chairs", form: "armchair", w: 0.76, d: 0.92 },
  { kind: "drum", label: "Brass drum", family: "Coffee tables", form: "coffee", w: 0.949, d: 0.949, round: true },
  { kind: "block", label: "Travertine table", family: "Coffee tables", form: "coffee", w: 1.15, d: 0.63 },
  { kind: "nest", label: "Nesting tables", family: "Coffee tables", form: "coffee", w: 1.27, d: 0.85 },
  { kind: "low", label: "Oval table", family: "Coffee tables", form: "coffee", w: 1.15, d: 0.63 },
  { kind: "plinth", label: "Plant stand", family: "Greenery", form: "green", w: 0.415, d: 0.415, round: true },
  { kind: "olive", label: "Olive tree", family: "Greenery", form: "green", w: 0.425, d: 0.425, round: true },
  { kind: "azalea", label: "Potted plant", family: "Greenery", form: "green", w: 0.469, d: 0.469, round: true },
  { kind: "opal", label: "Opal lamp", family: "Lighting", form: "lighting", w: 0.32, d: 0.32, round: true },
  { kind: "shade", label: "Linen floor lamp", family: "Lighting", form: "lighting", w: 0.359, d: 0.359, round: true },
  { kind: "fresco", label: "Silver weave", family: "Rugs", form: "rug", w: 3.03, d: 2.48, flat: true },
  { kind: "spice", label: "Medallion", family: "Rugs", form: "rug", w: 3.03, d: 2.48, flat: true },
  { kind: "pale", label: "Sisal", family: "Rugs", form: "rug", w: 3.03, d: 2.48, flat: true },
  { kind: "loop", label: "Ribbon", family: "Rugs", form: "rug", w: 3.03, d: 2.48, flat: true },
  { kind: "coast", label: "Headlands", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "arcs", label: "Nocturne", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "cutouts", label: "Cut paper", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "leaves", label: "Fronds", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "profile", label: "Cameo", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "still", label: "Wildflowers", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "mural", label: "Botanical", family: "Artwork", form: "art", w: 0.62, d: 0.041, h: 0.79, wall: true },
  { kind: "horizon", label: "Horizon", family: "Artwork", form: "art", w: 2.52, d: 0.041, h: 0.853, wall: true },
  { kind: "artScene", label: "Framed print", family: "Artwork", form: "art", w: 1.038, d: 0.041, h: 0.728, wall: true, custom: true },
  { kind: "artPortrait", label: "Framed print", family: "Artwork", form: "art", w: 0.647, d: 0.041, h: 0.867, wall: true, custom: true },
  { kind: "artSquare", label: "Framed print", family: "Artwork", form: "art", w: 0.752, d: 0.041, h: 0.752, wall: true, custom: true },
  { kind: "linen", label: "Linen queen", family: "Beds", form: "bed", w: 1.75, d: 2.146 },
  { kind: "scallop", label: "Velvet queen", family: "Beds", form: "bed", w: 1.75, d: 2.146 },
  { kind: "platform", label: "Oak platform", family: "Beds", form: "bed", w: 1.75, d: 2.146 },
  { kind: "double", label: "Upholstered double", family: "Beds", form: "bed", w: 1.55, d: 2.146 },
  { kind: "single", label: "Twin bed", family: "Beds", form: "bed", w: 1.15, d: 2.146 },
  { kind: "glass", label: "Brass nightstand", family: "Bedside", form: "side", w: 0.428, d: 0.397 },
  { kind: "reed", label: "Nightstand & stems", family: "Bedside", form: "side", w: 0.449, d: 0.41 },
  { kind: "oak", label: "Oak nightstand", family: "Bedside", form: "side", w: 0.449, d: 0.41 },
  {
    kind: "bistro",
    label: "Marble bistro set",
    family: "Dining",
    form: "dining",
    w: 1.01,
    d: 2.052,
    parts: [
      [0, 0, 1, 1],
      [0, 0.744, 0.539, 0.553],
      [0, -0.744, 0.539, 0.553],
    ],
  },
  {
    kind: "tulip",
    label: "Pedestal dining set",
    family: "Dining",
    form: "dining",
    w: 1.786,
    d: 1.786,
    parts: [
      [0, 0, 1, 1],
      [0, 0.63, 0.52, 0.526],
      [0, -0.63, 0.52, 0.526],
      [0.63, 0, 0.526, 0.52],
      [-0.63, 0, 0.526, 0.52],
    ],
  },
  {
    kind: "refectory",
    label: "Oak dining set",
    family: "Dining",
    form: "dining",
    w: 1.82,
    d: 1.43,
    parts: [
      [0, 0, 0.77, 1.43],
      [0.64, 0, 0.539, 1.23],
      [-0.64, 0, 0.539, 1.23],
    ],
  },
  {
    kind: "writing",
    label: "Writing desk",
    family: "Desks",
    form: "desk",
    w: 1.3,
    d: 0.986,
    parts: [
      [0, 0, 1.3, 0.591],
      [0, 0.414, 0.542, 0.553],
    ],
  },
  {
    kind: "work",
    label: "Workstation",
    family: "Desks",
    form: "desk",
    w: 1.3,
    d: 1.13,
    parts: [
      [0, 0, 1.3, 0.591],
      [0, 0.559, 0.542, 0.553],
    ],
  },
  { kind: "sideboard", label: "Credenza", family: "Storage", form: "cabinet", w: 1.278, d: 0.419 },
  { kind: "shelf", label: "Open bookcase", family: "Storage", form: "cabinet", w: 1.172, d: 0.374 },
];

export const furnitureCatalog: Record<string, FurnitureCatalogItem> = Object.fromEntries(
  furnitureItems.map((item) => [item.kind, item]),
);

export const furnitureFamilies: readonly string[] = [...new Set(furnitureItems.map((item) => item.family))];
