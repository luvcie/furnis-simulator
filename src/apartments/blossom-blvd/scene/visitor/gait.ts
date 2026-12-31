import { Euler, Quaternion, Vector3, type Bone, type Mesh, type MeshBasicMaterial, type SkinnedMesh } from "three";
import { rotateFloorOffset } from "../coordinates.ts";
import { clamp, angleDelta } from "../math.ts";
import { isPositionFree, type Footprint } from "../../design/placement.ts";
import { gazeController } from "./navigation.ts";

interface PlanarPose {
  x: number;
  z: number;
  yaw: number;
}

interface FacingPose {
  x: number;
  z: number;
  face: number;
}

interface StepState {
  how: string;
  long: number;
  t: number;
  start: PlanarPose;
  goal?: PlanarPose;
  opening?: boolean;
  pitch?: number;
}

interface FootState {
  s: number;
  id: string;
  x: number;
  z: number;
  yaw: number;
  step: StepState | null;
  progress: number;
  pitch: number;
  lift: number;
  landed?: number;
  time?: number;
  local: Vector3;
  angle: number;
}

interface LimbEntry {
  id: string;
  s: number;
  u: Vector3;
  v: Vector3;
  a: number;
  b: number;
  arm: Vector3;
  fore: Vector3;
  palm: Vector3;
  sole: Mesh & { material: MeshBasicMaterial };
  reach: number;
  toes: number;
  ankle: Vector3;
  foot: Quaternion;
  axis: Vector3;
  front: Vector3;
  radius: number;
  pivot: Vector3;
  knee: Vector3;
  tuck?: number;
}

const { sin, cos, abs, hypot, PI: mathPI } = Math;
const mix = (input: number, input2: number, input3: number): number => input + input3 * (input2 - input);
const clamp01 = (input: number, input2: number, input3: number): number =>
  clamp((input3 - input) / (input2 - input), 0, 1);
const smoothstep = (input: number, input2: number, input3: number): number => {
  const value = clamp01(input, input2, input3);
  return value * value * (3 - 2 * value);
};
const point3 = (input = 0, input2 = 0, input3 = 0): Vector3 => new Vector3(input, input2, input3);
const quatFromEuler = (input = 0, input2 = 0, input3 = 0): Quaternion =>
  new Quaternion().setFromEuler(new Euler(input, input2, input3, "YXZ"));
const quatBetween = (input: Vector3, input2: Vector3): Quaternion =>
  new Quaternion().setFromUnitVectors(input.clone().normalize(), input2.clone().normalize());
const offsetPoint = (input: Vector3, input2: Vector3, input3: number): Vector3 =>
  input.clone().addScaledVector(input2, input3);
const delta = (input: Vector3, input2: Vector3): Vector3 => input.clone().sub(input2);
const poseAt = ({ x, z, yaw }: PlanarPose): PlanarPose => ({ x, z, yaw });
const planarDistance = (input: { x: number; z: number }, input2: { x: number; z: number }): number =>
  hypot(input.x - input2.x, input.z - input2.z);
const damp = (input: number, input2: number): number => 1 - Math.exp(-input * input2);
const offsetPose = (input: FacingPose, offsetX: number, offsetZ: number, yaw = input.face): PlanarPose => {
  const [component, component2] = rotateFloorOffset(offsetX, offsetZ, yaw);
  return { x: input.x + component, z: input.z + component2, yaw };
};
function shapeFoot(items: ArrayLike<number> & { [index: number]: number }, input?: ArrayLike<number> & { [index: number]: number }): void {
  for (let index = 0; index < items.length; index += 3) {
    const item = items[index];
    const item2 = items[index + 1];
    if (item2 <= 0.168 || item2 >= 0.706) continue;
    const value = Math.sign(item);
    const value2 = clamp01(0.168, 0.455, item2);
    const value3 = clamp01(0.522, 0.706, item2);
    const offset = value2 * value2 * (3 - 2 * value2);
    const offset2 = 1 - value3 * value3 * (3 - 2 * value3);
    const amount = 0.132;
    const offset3 = amount * (0.214 * value - item);
    items[index] += offset3 * offset * offset2;
    if (!input) continue;
    const offset4 =
      6 * ((value2 * (1 - value2) * offset2) / 0.287 - (offset * value3 * (1 - value3)) / 0.184);
    const offset5 = input[index] / (1 - amount * offset * offset2);
    const offset6 = input[index + 1] - offset5 * offset3 * offset4;
    const value4 = input[index + 2];
    const offset7 = 32767 / Math.max(1, hypot(offset5, offset6, value4));
    input[index] = Math.round(offset5 * offset7);
    input[index + 1] = Math.round(offset6 * offset7);
    input[index + 2] = Math.round(value4 * offset7);
  }
}
const stepYawOffset = 0.112;
function toeTravel(input: number): number {
  const value = input < 0 ? -0.058 : 0.128;
  return 0.08545 * sin(input) + value * (1 - cos(input));
}
const shoeSample = (input: FacingPose, input2: number): PlanarPose => ({
  ...offsetPose(input, input2 * 0.078, input2 * 0.033),
  yaw: input.face + input2 * stepYawOffset,
});
const toeLift = (value: number): number => {
  const value2 = clamp(value, 0, 0.538);
  return Math.min(
    0.98,
    (0.031 + 2.83 * value2 * value2) * smoothstep(0.054, 0.133, value2) +
      0.192 * smoothstep(0.335, 0.495, value2),
  );
};
function beginStep(input: FootState, how: string, long: number, goal?: PlanarPose): void {
  input.step = { how, long, t: 0, start: poseAt(input), goal };
}
function stepBlocked(input: FacingPose, input2: FootState, toAngle: number, input3: number): boolean {
  const value = rotateFloorOffset(input2.x - input.x, input2.z - input.z, -toAngle);
  const value2 = abs(angleDelta(input2.yaw, toAngle));
  return value[1] < -input3 || value2 > 1.12 || value[0] * input2.s < -0.029 || Math.abs(value[0]) > 0.302;
}
function clampToWalkable<T extends PlanarPose>(
  result: T,
  input: { x: number; z: number },
  obstacles: Footprint[] | undefined,
): T {
  if (!obstacles) return result;
  const offset = result.x - input.x;
  const offset2 = result.z - input.z;
  const sinAngle = sin(result.yaw);
  const cosAngle = cos(result.yaw);
  const callback = (input2: number): boolean => {
    const x = input.x + offset * input2;
    const z = input.z + offset2 * input2;
    return (
      isPositionFree(obstacles, x, z, 0.064) &&
      isPositionFree(obstacles, x + 0.131 * sinAngle, z + 0.131 * cosAngle, 0.066)
    );
  };
  if (callback(1)) return result;
  let amount = 0;
  let amount2 = 1;
  for (let index = 0; index < 7; index++) {
    const offset3 = (amount + amount2) * 0.5;
    if (callback(offset3)) {
      amount = offset3;
    } else {
      amount2 = offset3;
    }
  }
  result.x = input.x + offset * amount;
  result.z = input.z + offset2 * amount;
  return result;
}
function gaitPlanner() {
  const feet: FootState[] = [1, -1].map((side) => ({
    s: side,
    id: side > 0 ? "L" : "R",
    x: 0,
    z: 0,
    yaw: 0,
    step: null,
    progress: 1,
    pitch: 0,
    lift: 0,
    local: point3(),
    angle: 0,
  }));
  let value: FacingPose | null = null;
  let speed = 0;
  let amount = 0;
  let value2 = false;
  let index = 1;
  let twist = 0;
  let toAngle = 0;
  let standing = 0;
  let rhythm = 0;
  let lean = 0;
  let clampedValue = 0;
  let amount2 = 0;
  let weight = 0;
  let roll = 0;
  function callback(options: FacingPose, input: number, input2: number, input3: Footprint[] | undefined) {
    const reset = !value || input2 > 0.17 || planarDistance(options, value) > 0.42;
    if (reset) {
      value = { ...options };
      value2 = false;
      speed = amount = twist = lean = rhythm = standing = clampedValue = amount2 = weight = roll = 0;
      toAngle = options.face;
      for (let feet2 of feet)
        Object.assign(feet2, clampToWalkable(shoeSample(options, feet2.s), options, input3), {
          step: null,
          progress: 1,
          pitch: 0,
          lift: 0,
        });
    }
    const prevValue = value!;
    const max = planarDistance(options, prevValue);
    const value3 = !reset && max > 17e-6 && input2 > 5e-5;
    const value4 = value3 ? Math.min(2.75, max / input2) : 0;
    const value5 = angleDelta(prevValue.face, options.face);
    const clampedValue2 = clamp(value5 / Math.max(0.005, input2), -8.5, 8.5);
    const value6 = smoothstep(1.37, 6.2, abs(clampedValue2));
    twist = mix(twist, clamp(clampedValue2, -6, 6), damp(9, input2));
    if (value3) {
      const toAngle2 = Math.atan2(options.x - prevValue.x, options.z - prevValue.z);
      toAngle += clamp(angleDelta(toAngle, toAngle2), -input2 * 9, input2 * 9);
    } else toAngle = options.face;
    speed = mix(speed, value4, damp(value3 ? 15 : 19, input2));
    const vigor = smoothstep(0.02, 1.22, speed);
    const fast = smoothstep(1.55, 2.61, speed);
    const offset = (0.16 + 0.232 * vigor + 0.173 * speed - 0.122 * fast) * (1 - 0.556 * value6);
    const offset2 = 0.896 + 0.084 * fast;
    const value7 = Math.min(0.2435 + 0.019 * fast, offset * (0.395 - 0.018 * fast));
    const value8 = !value3 && abs(value5) > 0.007;
    const value32 = value3 && value4 > 0.047;
    if (value32 && !value2) {
      index =
        planarDistance(offsetPose(options, 0, 0.31, toAngle), feet[0]) <
        planarDistance(offsetPose(options, 0, 0.31, toAngle), feet[1])
          ? 1
          : 0;
      if (abs(clampedValue2) > 1.5) {
        index = clampedValue2 > 0 ? 0 : 1;
      }
      if (feet[index].step) {
        index = 1 - index;
      }
      amount = 0;
      standing = 0;
    }
    amount -= max + 0.045 * abs(value5);
    if (value32) {
      const value10 = feet[index];
      const oe = stepBlocked(options, value10, toAngle, 0.498);
      if ((amount <= 0 || oe || value6 > 0.21) && !value10.step && !feet[1 - index].step) {
        const clampedValue4 = value2 ? clamp(-amount, 0, max) : max;
        clampedValue = value2 ? offset : clamp(0.174 + 0.139 * value4, 0.153, 0.408);
        amount2 = offset2;
        beginStep(value10, "stride", clampedValue * amount2);
        value10.step!.opening = !value2;
        value10.step!.t = (clampedValue4 - max) / value10.step!.long;
        amount = clampedValue - clampedValue4;
        index = 1 - index;
      }
      standing = 0;
    } else {
      standing += input2;
      if (feet.every((input4) => !input4.step)) {
        const feet2 = feet.map((input4) => {
          const te = clampToWalkable(shoeSample(options, input4.s), options, input3);
          const ce = abs(angleDelta(input4.yaw, te.yaw));
          const Me = planarDistance(input4, te) + 0.085 * ce;
          return !value8 && ce > 0.058 ? Math.max(Me, 0.069) : Me;
        });
        const oe = feet[feet2[1] > feet2[0] ? 1 : 0];
        if (Math.max(...feet2) > (value8 ? 0.041 : 0.064)) {
          const face = options.face + (value8 ? clampedValue2 * 0.154 : 0);
          beginStep(
            oe,
            "pivot",
            value8 ? 0.148 : clamp(0.162 + 0.301 * Math.max(...feet2), 0.176, 0.296),
            clampToWalkable(shoeSample({ ...options, face }, oe.s), options, input3),
          );
        }
      }
    }
    for (let feet2 of feet) {
      const oe = feet2.step;
      if (oe) {
        const he = oe.how === "stride";
        if (he) {
          const Be = value32 ? Math.max(1.27, 0.858 * abs(clampedValue2)) : 3.81;
          const Xe = oe.goal ? planarDistance(oe.start, oe.goal) : 0;
          const offset4 = (3.76 + 1.89 * fast) / Math.max(0.678, Xe);
          oe.t = Math.max(0, oe.t + Math.min(input2 * offset4, Math.max(max / oe.long, input2 * Be)));
          const value11 = Math.min(
            oe.long / Math.max(0.1, value4),
            1 / Math.max(1.23, 0.9 * abs(clampedValue2)),
          );
          const offset5 = Math.min(oe.long, value4 * value11) * Math.max(0, 1 - oe.t);
          const clampedValue4 = clamp(value4 / Math.max(0.56, speed), 0, 1);
          const $ = value32
            ? Math.min(0.988, offset5 + value7 * clampedValue4 * (oe.opening ? 0.826 : 1))
            : 0.036 * feet2.s;
          const clampedValue5 = clamp(clampedValue2 * value11 * (1 - oe.t), -0.92, 0.92);
          const Ae = clamp(angleDelta(options.face, toAngle), -0.514, 0.514);
          const ve = offsetPose(options, 0, $, options.face + Ae + 0.29 * clampedValue5);
          const [Ve, Oe] = rotateFloorOffset(
            feet2.s * (0.076 - 0.017 * vigor + 0.016 * value6),
            0,
            options.face + Ae + 0.63 * clampedValue5,
          );
          ve.x += Ve;
          ve.z += Oe;
          ve.yaw =
            options.face +
            clamp(angleDelta(options.face, toAngle), -0.33, 0.33) +
            clampedValue5 +
            stepYawOffset * feet2.s;
          clampToWalkable(ve, options, input3);
          if (!oe.goal) {
            oe.goal = ve;
          }
          const ye = damp(25, input2) * (1 - smoothstep(0.79, 1.01, oe.t));
          for (let Ce of ["x", "z"] as const) oe.goal[Ce] = mix(oe.goal[Ce], ve[Ce], ye);
          oe.goal.yaw += angleDelta(oe.goal.yaw, ve.yaw) * ye;
        } else oe.t += input2 / oe.long;
        const Ee = Math.min(1, oe.t);
        const je = oe.goal!;
        const start = oe.start;
        const le = smoothstep(0, 1, Ee);
        const ae = planarDistance(start, je);
        feet2.x = mix(start.x, je.x, le);
        feet2.z = mix(start.z, je.z, le);
        const re = sin(mathPI * Ee) ** 2 * (he ? 0.006 : 0.012);
        feet2.x += re * feet2.s * cos(options.face);
        feet2.z -= re * feet2.s * sin(options.face);
        feet2.yaw = start.yaw + angleDelta(start.yaw, je.yaw) * smoothstep(0.08, 0.93, Ee);
        const ee = he ? smoothstep(0.121, 1.125, ae) : 0;
        const de = sin(mathPI * Ee);
        feet2.lift =
          (0.018 + ee * (0.015 + 0.014 * vigor + 0.017 * fast)) * de * (1 + 0.33 * cos(mathPI * Ee));
        const fe = he ? (0.568 + 0.401 * vigor + 0.098 * fast) * ee : Math.max(0, oe.pitch ?? feet2.pitch);
        const offset3 = -0.231 * ee;
        if (oe.pitch === void 0) {
          oe.pitch = feet2.pitch;
        }
        feet2.pitch =
          mix(oe.pitch, fe, smoothstep(0, 0.19, Ee)) * (1 - smoothstep(0.194, 0.739, Ee)) +
          offset3 * smoothstep(0.59, 0.945, Ee);
        feet2.progress = Ee;
        if (Ee >= 1) {
          feet2.step = null;
          feet2.landed = feet2.pitch;
          feet2.time = 0;
        }
        clampToWalkable(feet2, options, input3);
      } else {
        feet2.time = (feet2.time || 0) + input2;
        feet2.lift = 0;
        feet2.progress = 1;
        feet2.pitch = (feet2.landed || 0) * (1 - smoothstep(0, 0.084 - 0.031 * fast, feet2.time));
      }
      const value10 = rotateFloorOffset(feet2.x - options.x, feet2.z - options.z, -options.face);
      const te = clamp(value10[1], -0.478, 0.278);
      if (te < -0.054) {
        feet2.pitch = Math.max(feet2.pitch, toeLift(-te));
      }
      let ce = -0.043 - 0.076 * smoothstep(0.085, 0.31, abs(te));
      if (oe) {
        const he = feet[feet2.s > 0 ? 1 : 0];
        const [Ee, je] = rotateFloorOffset(he.x - options.x, he.z - options.z, -options.face);
        const clampedValue4 = clamp(angleDelta(options.face, feet2.yaw), -0.52, 0.52);
        const le = clamp(angleDelta(options.face, he.yaw), -0.52, 0.52);
        const ae = sin(clampedValue4);
        const re = sin(le);
        const ee = toeTravel(feet2.pitch);
        const de = toeTravel(he.pitch);
        const fe = Ee + re * (de + 0.045) - ae * (ee + 0.045);
        const offset3 = je + cos(le) * (de + 0.045) - te - cos(clampedValue4) * (ee + 0.045);
        const Be = smoothstep(0.13, 0.34, abs(offset3));
        const Xe = 0.105 + 0.048 * abs(ae - re) + 0.016 * abs(re);
        const offset4 = (Ee + re * de - ae * ee) * feet2.s;
        ce = Math.max(0.054 - 0.013 * Be, fe * feet2.s + Xe * (1 - 0.6 * Be), offset4 + 0.112 - 0.027 * Be);
      }
      const Me = clamp(value10[0] * feet2.s, ce, oe ? 0.18 : 0.241);
      if (abs(Me * feet2.s - value10[0]) > 1e-5 || abs(te - value10[1]) > 1e-5) {
        const he = offsetPose(options, Me * feet2.s, te);
        feet2.x = he.x;
        feet2.z = he.z;
      }
      feet2.local = point3(Me * feet2.s, 0, te);
      feet2.angle = clamp(angleDelta(options.face, feet2.yaw), -0.52, 0.52);
    }
    const clampedValue3 = clampedValue ? clamp(2 - amount2 - amount / clampedValue, 0, 1.17) : 0;
    const side = feet[index].s;
    const value9 = value32 ? vigor * (1 - 0.78 * value6) : 0;
    const se = cos(mathPI * (clampedValue3 + 0.039)) ** 2;
    const ue = damp(23, input2);
    rhythm = mix(rhythm, side * cos(mathPI * (clampedValue3 + 0.024)) * value9, ue);
    lean = mix(lean, side * sin(mathPI * (clampedValue3 + 0.057)) * value9, ue);
    weight = mix(weight, value9, damp(15, input2));
    roll = mix(roll, value32 ? se : 0, damp(value32 ? 31 : 9, input2));
    const xe = feet.some((input4) => input4.step);
    value2 = value32;
    value = { ...options };
    return {
      feet,
      vigor,
      fast,
      lean,
      rhythm,
      twist,
      weight,
      roll,
      speed,
      standing,
      reset,
      active: !!(
        value32 ||
        value8 ||
        xe ||
        speed > 0.019 ||
        abs(lean) > 0.014 ||
        abs(twist) > 0.041 ||
        abs(rhythm) > 0.01
      ),
    };
  }
  return (input: FacingPose, input2: number, input3: number, input4: Footprint[] | undefined) => {
    if (!value || input3 > 0.17 || input3 <= 0.00834 || planarDistance(input, value) > 0.42)
      return callback(input, input2, input3, input4);
    const value3 = value;
    const value4 = angleDelta(value3.face, input.face);
    const value5 = Math.ceil(input3 * 120 - 1e-4);
    for (let index2 = 1; index2 < value5; index2++) {
      const offset = index2 / value5;
      callback(
        {
          x: mix(value3.x, input.x, offset),
          z: mix(value3.z, input.z, offset),
          face: value3.face + value4 * offset,
        },
        input2 / value5,
        input3 / value5,
        input4,
      );
    }
    return callback(input, input2 / value5, input3 / value5, input4);
  };
}
function createToeContact(
  input: Record<string, Vector3>,
  items: ArrayLike<number>,
  input2: ArrayLike<number>,
  input3: ArrayLike<number>,
): (input4: number, input5: number) => number {
  const value = Object.keys(input).indexOf("ToeL");
  const FootL = input.FootL;
  const ToeL = input.ToeL;
  const entries: number[] = [];
  for (let index = 0; index < items.length / 3; index++) {
    const item = items[index * 3];
    const item2 = items[index * 3 + 1];
    const item3 = items[index * 3 + 2];
    if (item < 0 || item2 > 0.062) continue;
    let amount = 0;
    for (let index2 = 0; index2 < 4; index2++) {
      if (input2[4 * index + index2] === value) {
        amount = input3[4 * index + index2] / 255;
      }
    }
    entries.push(item2 - FootL.y, item3 - FootL.z, (item2 - ToeL.y) * amount, (item3 - ToeL.z) * amount);
  }
  const samples = new Float32Array(entries);
  return (input4: number, input5: number): number => {
    if (!input4 && !input5) return FootL.y;
    const cosAngle = cos(input4);
    const sinAngle = sin(input4);
    const offset = cos(input5) - cosAngle;
    const offset2 = sin(input5) - sinAngle;
    let result = 0;
    for (let index = 0; index < samples.length; index += 4)
      result = Math.max(
        result,
        sinAngle * samples[index + 1] -
          cosAngle * samples[index] +
          offset2 * samples[index + 3] -
          offset * samples[index + 2],
      );
    return result;
  };
}
function solveVisitorPose({
  root,
  bones,
  rest,
  surfaces,
  shoes,
  broad,
  contact,
  obstructions,
  choose,
}: {
  root: any;
  bones: Record<string, Bone>;
  rest: Record<string, Vector3>;
  surfaces: Record<string, SkinnedMesh>;
  shoes: any[];
  broad: any;
  contact: (a: number, b: number) => number;
  obstructions?: () => Footprint[] | undefined;
  choose?: any;
}) {
  const callback = gazeController(choose);
  const callback2 = gaitPlanner();
  const entries: LimbEntry[] = [1, -1].map((side, index) => {
    const id = side > 0 ? "L" : "R";
    const value = rest["Foot" + id];
    const value2 = rest["Knee" + id];
    const value3 = rest["Thigh" + id];
    const items = delta(value2, value3);
    const value4 = delta(value, value2);
    const angle = items.length();
    const blue = value4.length();
    const arm = delta(rest["Elbow" + id], rest["Arm" + id]);
    const fore = delta(rest["Palm" + id], rest["Elbow" + id]);
    const palm = delta(rest["Digit31" + id], rest["Palm" + id]);
    return {
      id,
      s: side,
      u: items,
      v: value4,
      a: angle,
      b: blue,
      arm,
      fore,
      palm,
      sole: shoes[index],
      reach: angle + blue - 0.00165,
      toes: 0,
      ankle: point3(),
      foot: new Quaternion(),
      axis: point3(),
      front: point3(),
      radius: 0,
      pivot: point3(),
      knee: point3(),
    };
  });
  let amount = 0;
  let amount2 = 0;
  let amount3 = 0;
  let amount4 = 0;
  let amount5 = 0;
  let amount6 = 0;
  let y2 = 0;
  const callback3 = (boneIndex: string, input: Vector3, input2: Quaternion): Bone => {
    const bone = bones[boneIndex];
    bone.position.copy(input);
    bone.quaternion.copy(input2);
    return bone;
  };
  const callback4 = (index: string, boneIndex: string, input?: Quaternion): Bone => {
    const bone = bones[boneIndex];
    return callback3(
      index,
      delta(rest[index], rest[boneIndex]).applyQuaternion(bone.quaternion).add(bone.position),
      input || bone.quaternion,
    );
  };
  function result(input: FacingPose, input2: number, input3: number, input4?: number): boolean {
    root.position.set(input.x, 0, input.z);
    root.rotation.y = input.face;
    const obstacles = obstructions?.();
    const value = callback2(input, input2, input3, obstacles);
    const { vigor, fast, twist, lean, rhythm } = value;
    if (value.reset) {
      amount = amount2 = amount3 = amount4 = amount5 = amount6 = 0;
    } else {
      amount += input3;
    }
    const offset = 1 - vigor;
    const offset2 = input4 !== void 0;
    const clampedValue = offset2 ? clamp(-input4 * 0.82, -0.78, 0.94) : 0;
    const value2 = offset2
      ? { weight: 1, yaw: 0, eyes: 0, pitch: clampedValue * 0.63, up: clampedValue * 0.92 }
      : callback(input, value, input3);
    amount2 = sin(amount * 1.758) + 0.21 * sin(amount * 2.815 + 0.3);
    amount4 = mix(amount4, rhythm, damp(31.4, input3));
    amount5 = mix(amount5, twist, damp(6.4, input3));
    const se = 0.089 * sin(amount * 0.873 + 0.6) + 0.05 * sin(amount * 1.73) + 0.081;
    const ue = offset2
      ? 0
      : value2.yaw +
        se * offset * (1 - value2.weight) +
        0.607 * clamp(twist / 6, -1, 1) +
        0.024 * sin(amount * 2.63);
    amount3 = mix(amount3, clamp(ue, -0.71, 0.71), damp(5.67, input3));
    const xe = 0.004 + 0.011 * sin(amount * 0.711 + 0.42) + 0.0028 * sin(amount * 1.93);
    const x2 = offset * xe + 0.014 * lean;
    const oe = clamp(twist * 0.019, -0.12, 0.12);
    const value3 = quatFromEuler(0.002 + 0.03 * fast, -0.063 * rhythm - oe, 0.018 * lean + 0.011 * offset);
    const te = value.weight * (0.0046 + 0.0272 * value.roll);
    const ce = point3(x2, 0.8965 - te - 0.012 * fast + 78e-5 * amount2 * offset, 0.006 + 0.006 * vigor);
    for (let index = 0; index < 2; index++) {
      const value5 = value.feet[index];
      const $ = entries[index];
      const id = $.id;
      const Ae = value5.pitch;
      const ve = value5.angle;
      const Ve = quatFromEuler(Ae, ve, 0);
      const Oe = Ae < 0 ? -0.058 : 0.128;
      const ye = point3(0, -rest["Foot" + id].y, Oe);
      const Ce = delta(ye, ye.clone().applyQuaternion(quatFromEuler(Ae))).applyQuaternion(
        quatFromEuler(0, ve),
      );
      const qe = value5.local.clone().add(Ce);
      $.toes =
        value5.pitch > 0
          ? value5.pitch * (0.035 + 0.85 * smoothstep(0.027, 0.123, value5.lift))
          : value5.pitch;
      qe.y = contact(Ae, $.toes) + 0.0023 + value5.lift;
      const ke = delta(rest["Thigh" + id], rest.Hips).applyQuaternion(value3);
      const Re = ce.x + ke.x - qe.x;
      const tt = ce.z + ke.z - qe.z;
      const offset4 = qe.y - ke.y + Math.sqrt(Math.max(0, $.reach * $.reach - Re * Re - tt * tt));
      const be = Math.max(0, 0.009 - abs(offset4 - ce.y));
      ce.y = Math.min(ce.y, offset4) - (be * be) / 0.036;
      $.ankle = qe;
      $.foot = Ve;
      $.sole.position.set(value5.local.x + 0.051 * sin(ve), 0.017, value5.local.z + 0.051 * cos(ve));
      $.sole.rotation.order = "YXZ";
      $.sole.rotation.y = ve;
      $.sole.material.opacity = 0.49 * Math.exp(-10 * value5.lift);
    }
    if (!value.reset && y2) {
      const offset4 = y2 + input3 * (0.251 + 0.145 * fast);
      ce.y = Math.min(ce.y, offset4);
    }
    y2 = ce.y;
    callback3("Hips", ce, value3);
    broad.position.x = x2;
    broad.scale.z = 1 + 0.23 * vigor;
    const Me = quatFromEuler(
      0.011 + vigor * 0.037 + fast * 0.12 + 0.007 * amount2,
      0.081 * amount4 - oe * 0.37 + 0.025 * offset + 0.121 * amount3,
      -0.011 * offset - 0.012 * lean + oe * 0.31,
    );
    callback4("Lumbar", "Hips", value3.clone().slerp(Me, 0.6));
    callback4("Chest", "Lumbar", Me);
    const he =
      0.008 + 0.012 * offset + 0.043 * fast + 0.018 * sin(amount * 1.68 + 0.35) - 0.006 * lean + value2.pitch;
    const Ee = quatFromEuler(
      he,
      amount3 + 0.034 * amount4,
      -0.013 * offset + 0.019 * sin(amount * 0.979) + 0.005 * lean,
    );
    callback4("Neck", "Chest", Me.clone().slerp(Ee, 0.51));
    callback4("Head", "Neck", Ee);
    const je = quatFromEuler(
      -0.089 - 0.135 * vigor - 0.05 * abs(lean),
      amount3 * 0.79,
      amount6 - 0.06 * lean,
    );
    callback4("Tie", "Head", je);
    amount6 = mix(
      amount6,
      amount5 * 0.038 - 0.125 * amount4 + 0.028 * sin(amount * 2.133),
      damp(5.8, input3),
    );
    callback4(
      "Tail",
      "Tie",
      quatFromEuler(
        -0.018 - 0.16 * vigor - 0.144 * fast + 0.062 * lean,
        amount3 * 0.33,
        amount6 * 1.53 + 0.078 * lean,
      ),
    );
    const entries2 = [2.37, 6.41, 6.822, 11.538, 15.12, 19.118, 22.496];
    let le = 0;
    for (let entries22 of entries2) {
      const offset4 = (amount % 25.63) - entries22;
      le = Math.max(le, smoothstep(0, 0.071, offset4) * (1 - smoothstep(0.089, 0.209, offset4)));
    }
    const ae = 0.217 + 0.017 * sin(amount * 0.987) + 0.17 * value2.up + 0.012 * offset;
    surfaces.Face.morphTargetInfluences![0] = surfaces.Lashes.morphTargetInfluences![0] = mix(ae, 0.995, le);
    const re = 0.023 * Math.tanh(6 * sin(1.886 * amount));
    const ee = offset2
      ? re * 0.68
      : clamp(value2.eyes - amount3 * value2.weight + re + 0.046 * twist, -0.256, 0.256);
    const de = 0.041 + 0.013 * sin(0.933 * amount) + clamp(value2.up - value2.pitch, -0.09, 0.176);
    const fe = Ee.clone().multiply(quatFromEuler(de, ee, 0));
    for (let index = 0; index < 2; index++) {
      const value5 = value.feet[index];
      const $ = entries[index];
      const { id, s: Ae, ankle: ve } = $;
      const Oe = callback4("Thigh" + id, "Hips").position;
      const ye = delta(ve, Oe);
      const Ce = ye.length();
      const qe = ye.clone().normalize();
      const ke = point3(Ae * 0.006 + sin(value5.angle) * 0.24, 0, 1);
      ke.addScaledVector(qe, -ke.dot(qe)).normalize();
      const Re = ($.a * $.a + Ce * Ce - $.b * $.b) / (2 * Ce);
      const tt = Math.sqrt(Math.max(1e-6, $.a * $.a - Re * Re));
      $.axis = qe;
      $.front = ke;
      $.radius = tt;
      $.pivot = offsetPoint(Oe, qe, Re);
      $.knee = offsetPoint($.pivot, ke, tt);
    }
    const [entries3, Be] = entries;
    const Xe = entries3.knee.x - Be.knee.x;
    const value4 = abs(entries3.knee.z - Be.knee.z);
    const offset3 = 0.164 - 0.019 * smoothstep(0.06, 0.26, value4);
    if (Xe < offset3 + 0.01) {
      const value5 = Xe < offset3 - 0.01 ? offset3 - Xe : (offset3 + 0.01 - Xe) ** 2 / 0.04;
      const value6 = Math.min(0.36, value5 / (entries3.radius + Be.radius));
      for (let $ of entries) {
        $.front.applyAxisAngle($.axis, -$.s * value6);
        $.knee.copy($.pivot).addScaledVector($.front, $.radius);
      }
    }
    for (let index = 0; index < 2; index++) {
      const value5 = value.feet[index];
      const $ = entries[index];
      const { id, s: Ae, ankle: ve, foot: Ve, arm: Oe, fore: ye, palm: Ce } = $;
      callback4("Eye" + id, "Head", fe);
      const qe = bones["Thigh" + id];
      const ke = qe.position;
      const Re = $.knee;
      qe.quaternion.copy(quatBetween($.u, delta(Re, ke)));
      callback3("Knee" + id, Re, quatBetween($.v, delta(ve, Re)));
      callback3("Foot" + id, ve, Ve);
      const tt = $.toes;
      callback4("Toe" + id, "Foot" + id, quatFromEuler(tt, value5.angle, 0));
      const offset4 = "Shoulder" + id;
      const be = "Arm" + id;
      const Ie = "Elbow" + id;
      const He = "Palm" + id;
      const we = 0.012 * amount2 - 0.038 + 0.061 * fast;
      const me = Me.clone().multiply(quatFromEuler(0, 0.041 * amount4, we * Ae));
      callback4(offset4, "Chest", me);
      const Ye = 0.371 * amount4 + 0.068 * rhythm;
      const it =
        0.11 + 0.015 * Ae + 0.012 * amount2 + (Ye + 0.012) * Ae * (0.73 + 0.42 * fast) + 0.184 * fast;
      const [Nt, bt] = rotateFloorOffset(Ae * 0.303, 0.031, input.face);
      const zi = !!obstacles && !isPositionFree(obstacles, input.x + Nt, input.z + bt, 0.074);
      $.tuck = mix($.tuck || 0, zi ? 1 : 0, value.reset ? 1 : damp(12, input3));
      const Ci = 0.233 + 0.027 * abs(amount4) + 0.047 * fast - 0.072 * $.tuck;
      const vc = point3(Ae * Ci, -1, 0)
        .normalize()
        .applyQuaternion(quatFromEuler(it));
      const Ss = Me.clone().multiply(quatBetween(Oe, vc));
      callback4(be, offset4, Ss);
      const bo =
        0.296 +
        (0.022 + 0.074 * offset) * Ae +
        0.103 * vigor +
        0.72 * fast -
        0.084 * Ae * amount4 +
        0.016 * sin(amount * 1.529 + Ae) +
        $.tuck * 0.28;
      const Vi = point3(-Ae * (0.014 + 0.162 * fast), -1, 0)
        .normalize()
        .applyQuaternion(quatFromEuler(it - bo));
      const wo = callback4(Ie, be);
      Vi.applyQuaternion(Me);
      const So = wo.position.z + Vi.z * ye.length();
      const offset5 = 0.246 - 0.069 * smoothstep(0.095, 0.267, abs(So)) - 0.026 * $.tuck;
      const ir = clamp((offset5 * Ae + x2 - wo.position.x) / ye.length(), -0.535, 0.535);
      const Na = Math.sqrt(1 - ir * ir) / Math.max(0.1, hypot(Vi.y, Vi.z));
      Vi.set(ir, Vi.y * Na, Vi.z * Na);
      wo.quaternion.copy(quatBetween(ye, Vi));
      const Mc = 0.149 + 0.035 * offset + 0.063 * Ae * rhythm + 0.009 * sin(amount * 1.268 + Ae);
      const ef = point3(-Ae * (0.026 + 0.153 * fast), -1, 0)
        .normalize()
        .applyQuaternion(quatFromEuler(it - bo + Mc));
      const tf = Me.clone()
        .multiply(quatFromEuler(0, Ae * (0.637 + 0.055 * amount4), 0))
        .multiply(quatBetween(Ce, ef));
      callback4(He, Ie, tf);
      for (let Ts = 1; Ts <= 5; Ts++) {
        let Ua = He;
        for (let Ir = 1; Ir <= 3; Ir++) {
          const bc = "Digit" + Ts + Ir + id;
          const offset6 =
            (Ts === 1 ? -0.018 : [0, 0.117, 0.371, 0.201][Ir]) *
            (0.63 +
              0.085 * Ts +
              0.36 * vigor +
              0.32 * fast +
              offset * 0.093 * sin(1.864 * amount + Ae + 0.12 * Ts));
          const value6 = quatFromEuler(Ir === 1 ? (3.31 - Ts) * 0.153 : 0, 0, -Ae * offset6).multiply(
            bones[Ua].quaternion,
          );
          callback4(bc, Ua, value6);
          Ua = bc;
        }
      }
    }
    return value.active;
  }
  return result;
}

export { shapeFoot, createToeContact, solveVisitorPose };
