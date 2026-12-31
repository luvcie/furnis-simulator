const graphicsStorageKey = "furnis.graphics-preset";
const defaultGraphicsPreset: GraphicsPreset = "low";

export const graphicsPresets = {
  low: { label: "Low Spec", description: "Lower resolution with simpler lighting and reflections." },
  standard: { label: "High Spec", description: "Full lighting, reflections, and resolution." },
};

export type GraphicsPreset = keyof typeof graphicsPresets;

export function isGraphicsPreset(value: unknown): value is GraphicsPreset {
  return typeof value === "string" && Object.hasOwn(graphicsPresets, value);
}

export function readGraphicsPreset(
  storage?: Pick<Storage, "getItem">,
  fallback?: string | null,
): GraphicsPreset {
  try {
    const preset = (storage ?? window.localStorage).getItem(graphicsStorageKey);
    if (isGraphicsPreset(preset)) return preset;
  } catch {
    // The preference may be unavailable in a private window or offline tour.
  }
  return isGraphicsPreset(fallback) ? fallback : defaultGraphicsPreset;
}

export function saveGraphicsPreset(preset: GraphicsPreset, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? window.localStorage).setItem(graphicsStorageKey, preset);
  } catch {
    // The viewer still applies the choice for this session.
  }
}
