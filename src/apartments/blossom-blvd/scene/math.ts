import { Vector3 } from "three";
import { rotateFloorOffset, type FloorOffset } from "./coordinates.ts";

const PI = Math.PI;
const tau = PI * 2;
const degreesToRadians = PI / 180;
const wallHeight = 2.73;
const playerRadius = 0.213;
const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));
const angleDelta = (fromAngle: number, toAngle: number): number =>
  Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
const lerp = (start: number, end: number, amount: number): number => start + (end - start) * amount;
const vec3 = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

function walkOffset(strafe: number, forward: number, yaw: number, speed: number): FloorOffset {
  const length = Math.max(1, Math.hypot(strafe, forward));
  const stepScale = speed / length;
  return rotateFloorOffset(strafe * stepScale, forward * stepScale, yaw);
}

export { PI, tau, degreesToRadians, wallHeight, playerRadius, clamp, angleDelta, lerp, vec3, walkOffset };
