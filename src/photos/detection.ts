import type { Suggestion } from "../inventory/suggestions.ts";
import type { Belonging } from "../maps/schema.ts";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Detection {
  item: Suggestion;
  bounds: Rect;
  photo: number;
  preview: Blob;
}

// A desk photograph can include the desk itself, other furniture, people and pets.
// Only carry portable objects into the inventory.
const objects = new Map<string, [string, Belonging["kind"]]>([
  ["laptop", ["Laptop", "laptop"]], ["keyboard", ["Keyboard", "keyboard"]],
  ["cell phone", ["Phone", "phone"]], ["potted plant", ["Plant", "plant"]],
  ["cup", ["Mug", "mug"]], ["bottle", ["Bottle", "bottle"]],
  ["wine glass", ["Wine glass", "bottle"]], ["vase", ["Vase", "bottle"]],
  ["book", ["Book", "book"]], ["tv", ["Monitor", "box"]],
]);
for (const name of ["mouse", "remote", "clock", "scissors", "bowl", "fork", "knife", "spoon", "backpack",
  "handbag", "umbrella", "suitcase", "teddy bear", "toothbrush", "hair drier", "toaster", "sports ball"]) {
  objects.set(name, [name[0].toUpperCase() + name.slice(1), "box"]);
}

export function identify(label: string, score: number): Suggestion | undefined {
  const match = objects.get(label);
  if (!match) return;
  return { label: match[0], kind: match[1], confidence: score >= 0.7 ? "high" : score >= 0.46 ? "medium" : "low" };
}

// Both rectangles are fractions of the original image, with the back edge at the top.
export function estimateFootprint(bounds: Rect, frame: Rect, width: number, depth: number) {
  const left = (bounds.left - frame.left) / frame.width;
  const top = (bounds.top - frame.top) / frame.height;
  const w = bounds.width / frame.width, d = bounds.height / frame.height;
  if (left < 0 || top < 0 || left + w > 1 || top + d > 1 ||
      !(width * w >= 0.001 && width * w <= 10 && depth * d >= 0.001 && depth * d <= 10)) return;
  return { width: width * w, depth: depth * d, x: (left + w / 2 - 0.5) * width, z: (top + d / 2 - 0.5) * depth };
}

function similarColors(a?: string, b?: string) {
  if (!a || !b) return true;
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return Math.hypot(...[1, 3, 5].map(i => channel(a, i) - channel(b, i))) < 78;
}

export function possibleRepeat(current: Detection, prior: Detection[]) {
  return prior.find(other => other.photo !== current.photo && other.item.label === current.item.label &&
    similarColors(other.item.color, current.item.color));
}
