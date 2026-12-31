export type RoomId =
  | "living"
  | "dining"
  | "kitchen"
  | "primary"
  | "ensuite"
  | "guest"
  | "bath"
  | "hall"
  | "entry";

export type RoomEye = [number, number, number, number];

export interface RoomView {
  id: RoomId;
  title: string;
  size?: string;
  eye: RoomEye;
  lens?: number;
  photo?: string;
}

export type WindowOutlookSite = [number, number, number, number, number];

export interface WindowOutlook {
  id: "west" | "south";
  title: string;
  sites: WindowOutlookSite[];
}

export type FloorArea =
  | [number, number, number, number]
  | [number, number, number, number, string];

export const roomViews: RoomView[] = [
  {
    id: "living",
    title: "Living room",
    size: "18′3″ × 14′6″",
    eye: [4.341, 4.761, 2.222, -0.173],
    lens: 1.048,
    photo: "Living",
  },
  {
    id: "dining",
    title: "Dining room",
    size: "8′2″ × 10′4″",
    eye: [1.99, 8.09, 2.81, -0.23],
  },
  {
    id: "kitchen",
    title: "Kitchen",
    eye: [3.508, 8.421, 3.107, -0.045],
    lens: 1.361,
    photo: "Kitchen",
  },
  {
    id: "primary",
    title: "Primary bedroom",
    size: "10′ × 13′2″",
    eye: [5.351, 7.196, -2.469, -0.148],
    lens: 1.231,
    photo: "Bedroom",
  },
  { id: "ensuite", title: "En suite", eye: [6.01, 6.18, -0.82, -0.19] },
  {
    id: "guest",
    title: "Second bedroom",
    size: "12′ × 13′1″",
    eye: [3.132, 3.145, 0.942, -0.21],
  },
  { id: "bath", title: "Hall bath", eye: [6, 2.65, -2.35, -0.17] },
  {
    id: "hall",
    title: "Hall",
    eye: [3.527, 5.381, Math.PI, -0.111],
    lens: 1.156,
    photo: "Hall",
  },
  { id: "entry", title: "Entry", eye: [9.88, 2.02, 1.44, -0.09] },
];

export const windowOutlooks: WindowOutlook[] = [
  {
    id: "west",
    title: "Rooftops",
    sites: [
      [0.756, 1.341, 1.563, -0.253, 1.213],
      [0.452, 4.794, 1.526, -0.271, 0.876],
      [0.691, 5.93, 1.52, -0.24, 1.075],
      [1.286, 7.302, 1.296, -0.164, 1.864],
      [0.592, 2.357, 1.553, -0.247, 0.998],
      [0.703, 9.281, 1.477, -0.23, 1.151],
    ],
  },
  {
    id: "south",
    title: "Brownstones",
    sites: [
      [6.824, 10.738, 3.166, -0.246, 1.143],
      [5.941, 10.55, 3.208, -0.228, 1.252],
      [3.746, 10.591, 3.175, -0.254, 1.18],
      [1.387, 10.566, 3.238, -0.246, 1.16],
    ],
  },
];

// Each floor rectangle is [minX, minZ, maxX, maxZ, optional surface label].
export const floorAreas: FloorArea[] = [
  [-0.11, -0.04, 4.13, 3.75],
  [4.08, 1.095, 5.58, 3.77],
  [5.5, 1.095, 6.13, 2.32],
  [6.07, 0.4, 10.48, 2.32],
  [8.59, 2.31, 10.48, 2.82],
  [-0.11, 3.73, 5.505, 8.06],
  [5.5, 2.32, 8.25, 6.6, "bath"],
  [-0.11, 8.05, 5.17, 11.39],
  [4.89, 6.59, 8.25, 11.39],
];

export function getRoomView(roomId: string): RoomView {
  return roomViews.find((room) => room.id === roomId) ?? roomViews[0];
}

export function roomAtPosition(x: number, z: number): RoomId {
  if (z < 3.75 && x < 3.51) return "guest";
  if (x > 5.51 && z > 2.3 && z < 4.44 && x < 8.28) return "bath";
  if (x > 5.51 && z >= 4.44 && z < 6.59 && x < 8.28) return "ensuite";
  if (x > 4.82 && z >= 6.59) return "primary";
  if (z < 2.38 || x > 8.28) return "entry";
  if (z >= 8.18) return x < 2.42 ? "dining" : "kitchen";
  if (z < 3.78 || (x > 3.5 && x < 4.145 && z < 6.54)) return "hall";
  return "living";
}

export function isInsideFloor(x: number, z: number): boolean {
  return floorAreas.some(([minX, minZ, maxX, maxZ]) =>
    x >= minX && x <= maxX && z >= minZ && z <= maxZ,
  );
}
