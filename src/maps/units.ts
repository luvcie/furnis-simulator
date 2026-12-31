export type UnitSystem = "metric" | "imperial";

export const DEFAULT_UNIT_SYSTEM: UnitSystem = "metric";
export const UNITS_STORAGE_KEY = "furnis.units.v1";

const METERS_PER_FOOT = 0.3048;
const METERS_PER_INCH = 0.0254;
const SQ_FEET_PER_SQ_METER = 1 / (METERS_PER_FOOT * METERS_PER_FOOT);

export function isUnitSystem(value: unknown): value is UnitSystem {
  return value === "metric" || value === "imperial";
}

export function readUnitSystem(storage?: Pick<Storage, "getItem">): UnitSystem {
  try {
    const store = storage ?? globalThis.localStorage;
    const raw = store?.getItem(UNITS_STORAGE_KEY);
    return isUnitSystem(raw) ? raw : DEFAULT_UNIT_SYSTEM;
  } catch {
    return DEFAULT_UNIT_SYSTEM;
  }
}

export function saveUnitSystem(unit: UnitSystem, storage?: Pick<Storage, "setItem">): void {
  try {
    const store = storage ?? globalThis.localStorage;
    store?.setItem(UNITS_STORAGE_KEY, unit);
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

/** Format a length in meters for display. */
export function formatLength(meters: number, unit: UnitSystem): string {
  if (!Number.isFinite(meters)) return unit === "metric" ? "0 m" : `0' 0"`;
  const abs = Math.abs(meters);
  const sign = meters < 0 ? "-" : "";

  if (unit === "metric") {
    if (abs < 1) {
      const cm = Math.round(abs * 100);
      return `${sign}${cm} cm`;
    }
    const rounded = Math.round(abs * 100) / 100;
    const text = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2).replace(/0$/, "");
    return `${sign}${text} m`;
  }

  const totalInches = Math.round(abs / METERS_PER_INCH);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  if (feet === 0) return `${sign}${inches}"`;
  if (inches === 0) return `${sign}${feet}'`;
  return `${sign}${feet}' ${inches}"`;
}

/** Format a length for editable input fields. */
export function formatLengthInput(meters: number, unit: UnitSystem): string {
  if (!Number.isFinite(meters)) return "";
  if (unit === "metric") {
    return (Math.round(meters * 1000) / 1000).toString();
  }
  const totalInches = Math.round(meters / METERS_PER_INCH);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  if (feet === 0) return `${inches}"`;
  if (inches === 0) return `${feet}'`;
  return `${feet}' ${inches}"`;
}

/** Format an area in square meters for display. */
export function formatArea(sqMeters: number, unit: UnitSystem): string {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return unit === "metric" ? "0 m²" : "0 sq ft";
  if (unit === "metric") {
    const rounded = sqMeters >= 10 ? sqMeters.toFixed(1) : sqMeters.toFixed(2);
    return `${rounded.replace(/\.0$/, "")} m²`;
  }
  return `${Math.round(sqMeters * SQ_FEET_PER_SQ_METER)} sq ft`;
}

/**
 * Parse a user-typed length into meters.
 * Supports metric (4.25, 4,25, 4.25m, 425cm, 4250mm) and imperial (12'6", 12ft 6in, 12.5', 36in, 36").
 */
export function parseLength(raw: string, defaultUnit: UnitSystem = "metric"): number | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/,/g, ".")
    .replace(/[′’]/g, "'")
    .replace(/[″“”]/g, '"');
  if (!cleaned) return null;

  // Feet + optional inches: e.g. 12' 6", 12'6, 12ft 6in, 12 ft 6.5 in
  const ftIn = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/,
  );
  if (ftIn) {
    const feet = Number.parseFloat(ftIn[1]);
    const inches = ftIn[2] ? Number.parseFloat(ftIn[2]) : 0;
    if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
    return feet * METERS_PER_FOOT + inches * METERS_PER_INCH;
  }

  // Inches only: e.g. 36", 36in
  const inOnly = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/);
  if (inOnly) {
    const inches = Number.parseFloat(inOnly[1]);
    return Number.isFinite(inches) ? inches * METERS_PER_INCH : null;
  }

  // Millimeters: e.g. 4250mm
  const mmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*mm$/);
  if (mmMatch) {
    const mm = Number.parseFloat(mmMatch[1]);
    return Number.isFinite(mm) ? mm / 1000 : null;
  }

  // Centimeters: e.g. 425cm
  const cmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*cm$/);
  if (cmMatch) {
    const cm = Number.parseFloat(cmMatch[1]);
    return Number.isFinite(cm) ? cm / 100 : null;
  }

  // Meters: e.g. 4.25m
  const mMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*m$/);
  if (mMatch) {
    const m = Number.parseFloat(mMatch[1]);
    return Number.isFinite(m) ? m : null;
  }

  // Plain number: interpreted in the active unit system (meters for metric, feet for imperial)
  const bare = cleaned.match(/^(\d+(?:\.\d+)?)$/);
  if (bare) {
    const value = Number.parseFloat(bare[1]);
    if (!Number.isFinite(value)) return null;
    return defaultUnit === "metric" ? value : value * METERS_PER_FOOT;
  }

  return null;
}

/** Return sensible grid spacings (major, minor) in meters for the given unit system. */
export function gridSpacing(unit: UnitSystem): { major: number; minor: number } {
  return unit === "metric"
    ? { major: 1, minor: 0.1 }
    : { major: METERS_PER_FOOT * 4, minor: METERS_PER_FOOT * 0.5 };
}
