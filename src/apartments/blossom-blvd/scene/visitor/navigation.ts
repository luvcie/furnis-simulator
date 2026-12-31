import { furnitureCatalog } from "../../../../design/catalog.ts";
import { fittedStorage, wallRects, windowSpans } from "../shell.ts";
import { clamp, angleDelta } from "../math.ts";

export interface LookTarget {
  id: string;
  x: number;
  z: number;
  y: number;
}

const sightlineRects: Array<[number, number, number, number, ...any[]]> = [...wallRects, ...fittedStorage];
const windowLookouts = windowSpans.map(([wall, start, end], index) => {
  const center = (start + end) * 0.5;
  return {
    x: wall === "west" ? 0.04 : center,
    z: wall === "west" ? center : 11.24,
    y: 1.49,
    id: "view" + index,
  };
});
const formEyeHeights: Record<string, number> = {
  sofa: 0.86,
  green: 1.13,
  dining: 0.91,
  bed: 0.83,
  cabinet: 1.12,
  lighting: 1.37,
  armchair: 0.87,
  coffee: 0.56,
};
function isSightlineBlocked(origin: { x: number; z: number }, deltaX: number, deltaZ: number): boolean {
  const inverseX = 1 / (deltaX || 1e-8);
  const inverseZ = 1 / (deltaZ || 1e-8);
  for (let [left, near, right, far] of sightlineRects) {
    const leftDistance = (left - origin.x) * inverseX;
    const rightDistance = (right - origin.x) * inverseX;
    const nearDistance = (near - origin.z) * inverseZ;
    const farDistance = (far - origin.z) * inverseZ;
    if (
      Math.max(0, Math.min(leftDistance, rightDistance), Math.min(nearDistance, farDistance)) <
      Math.min(0.99, Math.max(leftDistance, rightDistance), Math.max(nearDistance, farDistance))
    )
      return true;
  }
  return false;
}
function chooseLookTarget(
  pose: { x: number; z: number; face: number },
  items: any[],
  previousTargetId: string | null | undefined,
  walking: boolean,
): LookTarget | null {
  let bestScore = 0;
  let target: LookTarget | null = null;
  function consider(candidate: { id: string; x: number; z: number }, y: number, priority: number): void {
    const deltaX = candidate.x - pose.x;
    const deltaZ = candidate.z - pose.z;
    const distance = Math.hypot(deltaX, deltaZ);
    if (distance < 0.69 || distance > 4.85) return;
    const bearing = Math.abs(angleDelta(pose.face, Math.atan2(deltaX, deltaZ)));
    if (bearing > (walking ? 0.785 : 1.187)) return;
    const score =
      (priority * (candidate.id === previousTargetId ? 0.41 : 1) * (0.58 + 0.42 * Math.sin(2.05 * bearing))) /
      (0.87 + 0.215 * distance);
    if (!(score <= bestScore || isSightlineBlocked(pose, deltaX, deltaZ))) {
      bestScore = score;
      target = { id: candidate.id, x: candidate.x, z: candidate.z, y };
    }
  }
  for (let windowLookout of windowLookouts) consider(windowLookout, windowLookout.y, 1.03);
  for (let item of items) {
    const definition = furnitureCatalog[item.kind];
    if (definition.wall) {
      if ((pose.x - item.x) * Math.sin(item.a) + (pose.z - item.z) * Math.cos(item.a) > 0.24) {
        consider(item, item.y, 1.18);
      }
    } else {
      if (formEyeHeights[definition.form]) {
        consider(item, formEyeHeights[definition.form] * item.scale, 0.755);
      }
    }
  }
  return target;
}
function gazeController(
  chooseTarget?: (
    pose: { x: number; z: number; face: number },
    previousTargetId: string | null | undefined,
    walking: boolean,
  ) => LookTarget | null,
) {
  let target: LookTarget | null = null;
  let previousTargetId: string | null | undefined = null;
  let elapsed = 0;
  let lastLookAt = 0.69;
  let nextLookAt = 0.69;
  let pitch = 0;
  let eyes = 0;
  let up = 0;
  return (
    pose: { x: number; z: number; face: number },
    gait: { reset: boolean; speed: number; twist: number; vigor: number },
    deltaTime: number,
  ) => {
    if (gait.reset) {
      target = previousTargetId = null;
      elapsed = pitch = eyes = up = 0;
      nextLookAt = 0.69;
    } else {
      elapsed += deltaTime;
    }
    const walking = gait.speed > 0.24;
    if (elapsed >= nextLookAt) {
      lastLookAt = elapsed;
      nextLookAt = lastLookAt + 3.9 + 1.067 * Math.cos(lastLookAt * 1.623);
      target = chooseTarget?.(pose, previousTargetId, walking) ?? null;
      previousTargetId = target?.id;
    }
    let yawTarget = 0;
    let pitchTarget = 0;
    let weight = 0;
    if (target) {
      const deltaX = target.x - pose.x;
      const deltaZ = target.z - pose.z;
      const lookAge = elapsed - lastLookAt;
      const yawError = angleDelta(pose.face, Math.atan2(deltaX, deltaZ));
      const distance = Math.hypot(deltaX, deltaZ);
      if (distance < 0.585 || Math.abs(yawError) > 1.23 || lookAge > 2.391 || Math.abs(gait.twist) > 1.28) {
        target = null;
      } else {
        weight = clamp((2.391 - lookAge) * 3, 0, 1) * (1 - gait.vigor * 0.56);
        yawTarget = clamp(yawError, -0.745, 0.745) * weight;
        pitchTarget = clamp(Math.atan2(1.574 - target.y, distance), -0.212, 0.359) * weight;
      }
    }
    pitch += (pitchTarget * 0.64 - pitch) * (1 - Math.exp(-deltaTime * 5.2));
    eyes += (yawTarget - eyes) * (1 - Math.exp(-deltaTime * 31));
    up += (pitchTarget - up) * (1 - Math.exp(-deltaTime * 26));
    return { yaw: yawTarget * 0.731, pitch, eyes, up, weight };
  };
}

export { chooseLookTarget, gazeController };
