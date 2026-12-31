import type { RoomId } from "./rooms.ts";

export type Rect2D = [number, number, number, number];
export type FacadeDirection = "west" | "south";
export type WindowSpan = [FacadeDirection, number, number, number];
export type DoorwayAxis = "x" | "z";
export type Doorway = [DoorwayAxis, number, number, number];
export type FittedStorage = [number, number, number, number, FacadeDirection, number];
export type WallSite = [number, number, number, number, RoomId];

// Wall footprints are [minX, minZ, maxX, maxZ].
export const wallRects: Rect2D[] = [
  [-0.26, -0.14, 4.19, 0],
  [-0.26, -0.07, 0.43, 0.46],
  [-0.26, 0.42, 0.01, 0.71],
  [3.2, 0, 4.19, 0.46],
  [4.05, 0.43, 4.19, 2.52],
  [3.39, 2.4, 4.18, 2.52],
  [3.39, 2.48, 3.5, 2.7],
  [-0.26, 2.96, 0.23, 3.4],
  [-0.26, 3.14, 1.02, 3.78],
  [-0.26, 3.36, 0, 4.14],
  [0.98, 3.66, 3.5, 3.78],
  [3.39, 3.57, 3.5, 3.71],
  [4.13, 1.03, 6.16, 1.16],
  [6.03, 0.34, 6.16, 1.16],
  [6.12, 0.34, 10.56, 0.47],
  [7.64, 0.43, 7.77, 1.16],
  [9.14, 0.45, 9.4, 1.31],
  [10.42, 0.46, 10.56, 1.81],
  [10.42, 2.72, 10.56, 2.89],
  [8.55, 2.76, 10.47, 2.89],
  [8.2, 2.25, 8.65, 2.89],
  [5.43, 2.25, 5.6, 2.37],
  [6.53, 2.25, 8.3, 2.37],
  [5.43, 2.35, 5.56, 5.23],
  [8.19, 2.37, 8.32, 11.47],
  [5.52, 4.24, 8.23, 4.55],
  [7.33, 3.97, 8.21, 4.79],
  [4.73, 5.24, 5.56, 6.66],
  [5.42, 5.08, 5.56, 5.31],
  [4.73, 6.58, 4.85, 6.72],
  [5.46, 6.53, 5.61, 6.65],
  [6.56, 6.53, 8.19, 6.65],
  [6.56, 6.63, 6.68, 7.35],
  [4.73, 7.63, 4.85, 8.19],
  [4.25, 7.7, 4.78, 8.18],
  [4.72, 8.07, 5.15, 11.36],
  [4.27, 8.07, 4.81, 8.18],
  [4.27, 10.41, 4.8, 11.37],
  [4.25, 11.28, 5.31, 11.5],
  [7.64, 11.08, 8.32, 11.57],
  [7.46, 11.28, 7.72, 11.57],
  [-0.26, 7.57, 1.18, 8.43],
  [-0.26, 7.64, 0, 8.79],
  [2.47, 8.14, 3.24, 8.47],
  [2.01, 11.28, 3.24, 11.57],
  [2.19, 11.06, 3.24, 11.43],
];

// Window spans are [facade, start, end, panels].
export const windowSpans: WindowSpan[] = [
  ["west", 0.71, 2.96, 2],
  ["west", 4.14, 7.57, 3],
  ["west", 8.79, 11.41, 3],
  ["south", -0.16, 2.01, 2],
  ["south", 3.24, 4.25, 1],
  ["south", 5.31, 7.46, 2],
];

export const windowRects: Rect2D[] = windowSpans.map(([facade, start, end]) =>
  facade === "west" ? [-0.205, start, 0.008, end] : [start, 11.27, end, 11.47],
);

// Door openings are [axis, position, spanStart, spanEnd].
export const doorways: Doorway[] = [
  ["x", 3.445, 2.7, 3.57],
  ["z", 2.31, 5.6, 6.53],
  ["z", 6.59, 5.61, 6.56],
  ["x", 4.79, 6.72, 7.63],
];

// Fitted storage extends a footprint with [facade, doors].
export const fittedStorage: FittedStorage[] = [
  [3.44, 0.46, 4.05, 2.4, "west", 3],
  [6.16, 0.47, 7.64, 1.11, "south", 2],
  [7.77, 0.47, 9.14, 1.11, "south", 2],
  [9.4, 0.47, 10.42, 1.28, "south", 2],
  [6.68, 6.65, 8.19, 7.28, "south", 2],
];

export const blockedRects: Rect2D[] = [
  [10.42, 1.79, 10.56, 2.79],
  ...fittedStorage.map((rect): Rect2D => [rect[0], rect[1], rect[2], rect[3]]),
  [2.32, 8.46, 3.225, 11.15],
  [4.235, 8.18, 4.72, 10.41],
  [7.39, 2.37, 8.19, 3.97],
  [7.39, 4.79, 8.19, 6.53],
  [6.48, 3.65, 7.21, 4.24],
  [6.48, 4.55, 7.21, 5.14],
  [5.81, 3.56, 6.23, 4.24],
  [5.81, 4.55, 6.23, 5.23],
];

export const obstacleRects: Rect2D[] = [...wallRects, ...windowRects, ...blockedRects];

// Artwork sites are [x, z, yaw, width, roomId].
export const wallSites: WallSite[] = [
  [1.8, 3.79, 0, 3.22, "living"],
  [4.715, 5.93, -Math.PI / 2, 1.3, "living"],
  [0.6, 7.56, Math.PI, 1.1, "living"],
  [1.84, 0.012, 0, 2.68, "guest"],
  [0.67, 0.47, 0, 0.44, "guest"],
  [2.18, 3.65, Math.PI, 2.29, "guest"],
  [8.18, 9.22, -Math.PI / 2, 3.52, "primary"],
  [5.16, 9.75, Math.PI / 2, 2.9, "primary"],
  [7.4, 7.29, 0, 1.38, "primary"],
  [5.12, 1.17, 0, 1.7, "entry"],
  [9.52, 2.75, Math.PI, 1.61, "entry"],
  [4.197, 1.769, Math.PI / 2, 1.08, "entry"],
  [0.6, 8.445, 0, 1.06, "dining"],
  [2.453, 8.304, -Math.PI / 2, 0.27, "dining"],
  [5.41, 4.05, -Math.PI / 2, 1.95, "hall"],
  [7, 2.38, 0, 0.68, "bath"],
  [5.57, 5.95, Math.PI / 2, 1.1, "ensuite"],
  [5.57, 2.97, Math.PI / 2, 1.05, "bath"],
];
