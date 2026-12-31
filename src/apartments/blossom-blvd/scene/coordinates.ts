import { wallSites } from "./shell.ts";

export type FloorOffset = [number, number];

export interface WallPlacement {
  x: number;
  z: number;
  a: number;
  y: number;
  site: number;
  offset: number;
}

export function rotateFloorOffset(x: number, z: number, angle: number): FloorOffset {
  return [
    Math.cos(angle) * x + Math.sin(angle) * z,
    Math.cos(angle) * z - Math.sin(angle) * x,
  ];
}

export function wallPlacement(site: number, offset = 0, height = 1.6): WallPlacement {
  const [wallX, wallZ, angle] = wallSites[site];
  const [offsetX, offsetZ] = rotateFloorOffset(offset, 0.021, angle);
  return { x: wallX + offsetX, z: wallZ + offsetZ, a: angle, y: height, site, offset };
}
