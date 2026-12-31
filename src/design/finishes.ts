export interface FinishPalette {
  readonly name: string;
  readonly wall: string;
  readonly main: string;
  readonly seat: string;
  readonly ivory: string;
  readonly accent: string;
  readonly pop: string;
  readonly ink: string;
  readonly rug: string;
  readonly wood: string;
}

export type FinishPaletteId =
  | "pearl"
  | "linen"
  | "jewel"
  | "ochre"
  | "mist"
  | "clay"
  | "pine"
  | "mono";

export const finishPalettes: Record<string, FinishPalette> = {
  pearl: {
    name: "Pearl",
    wall: "#f1f0ed",
    main: "#d6d3cc",
    seat: "#f6ebd9",
    ivory: "#fbf7f1",
    accent: "#bd8282",
    pop: "#b85371",
    ink: "#48433e",
    rug: "#a89e93",
    wood: "#a06842",
  },
  linen: {
    name: "Linen",
    wall: "#ede9de",
    main: "#e8dac6",
    seat: "#c5ad89",
    ivory: "#fffdf2",
    accent: "#ada98d",
    pop: "#b56643",
    ink: "#504638",
    rug: "#d1c0a7",
    wood: "#bc9566",
  },
  jewel: {
    name: "Jewel",
    wall: "#f0dfc8",
    main: "#195d57",
    seat: "#9a323c",
    ivory: "#fff2d9",
    accent: "#af3b44",
    pop: "#e4aa36",
    ink: "#223941",
    rug: "#b04132",
    wood: "#805031",
  },
  ochre: {
    name: "Ochre",
    wall: "#eee4d1",
    main: "#b96032",
    seat: "#566548",
    ivory: "#fbefd0",
    accent: "#535c33",
    pop: "#e39d33",
    ink: "#302f2a",
    rug: "#d0aa7d",
    wood: "#794329",
  },
  mist: {
    name: "Lagoon",
    wall: "#edf0e9",
    main: "#49677e",
    seat: "#dad3bd",
    ivory: "#f5efe3",
    accent: "#d98b65",
    pop: "#7a9b89",
    ink: "#1b3341",
    rug: "#b7c4c0",
    wood: "#754631",
  },
  clay: {
    name: "Clay",
    wall: "#f3dccd",
    main: "#c77155",
    seat: "#f6d9a8",
    ivory: "#fdf4ea",
    accent: "#766b94",
    pop: "#e88b57",
    ink: "#652f32",
    rug: "#da9d80",
    wood: "#ad6647",
  },
  pine: {
    name: "Grove",
    wall: "#e5eadf",
    main: "#516248",
    seat: "#ab8057",
    ivory: "#f1ead7",
    accent: "#ac512d",
    pop: "#d7b66c",
    ink: "#293b2f",
    rug: "#aab098",
    wood: "#88623d",
  },
  mono: {
    name: "Graphite",
    wall: "#e4e3e0",
    main: "#424443",
    seat: "#8b8a80",
    ivory: "#fff9f0",
    accent: "#817064",
    pop: "#a28161",
    ink: "#201f1e",
    rug: "#b9b8ab",
    wood: "#60483a",
  },
};

export interface LayoutPresetSummary {
  readonly id: string;
  readonly label: string;
  readonly paletteId: FinishPaletteId;
}

export const layoutPresets: readonly LayoutPresetSummary[] = [
  { id: "original", label: "Original", paletteId: "pearl" },
  { id: "minimal", label: "Minimalist", paletteId: "linen" },
  { id: "maximal", label: "Maximalist", paletteId: "jewel" },
  { id: "modern", label: "Mid-century", paletteId: "ochre" },
  { id: "office", label: "Live & work", paletteId: "mist" },
];
