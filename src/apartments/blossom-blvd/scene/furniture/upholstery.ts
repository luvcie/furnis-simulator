import { BoxGeometry, Color, NoColorSpace, Vector2, type BufferGeometry } from "three";
import { PI, tau, clamp } from "../math.ts";
import { seededRandom, paintTexture, cachedTexture } from "../materials/textures.ts";
import { cachedMaterial, matteMaterial, fabricMaterial, doubleSided } from "../materials/library.ts";
import { addGroup, addMesh, addRod, addTube, addSurface } from "../geometry/primitives.ts";

interface UpholsteryOptions {
  seed?: number;
  loft?: number;
  axis?: number;
  rumple?: number;
  welt?: number;
  shape?: ((pos: [number, number, number], u: number, v: number, w: number) => void) | null;
  align?: number | number[];
  res?: number;
  thread?: any;
}

const square = (input: number): number => input * input;
const softCurve = (input: number): number => 0.25 * input + 0.75 * Math.sin((input * PI) / 2);
const falloff = (input: number): number => 1 - square(input);
const segmentCount = (input: number, input2: number): number => 2 * Math.round(clamp(3 + input2 * input * 0.72, 3, 14));
function weldNormals<T extends BufferGeometry>(input: T): T {
  input.computeVertexNormals();
  const { position, normal } = input.attributes;
  const count = position.count;
  const posArr = position.array;
  const normArr = normal.array as Float32Array;
  const lookup = new Map<number, number>();
  const sumX: number[] = [];
  const sumY: number[] = [];
  const sumZ: number[] = [];
  const vertexGroup = new Int32Array(count);
  const groupCounts: number[] = [];
  for (let index = 0; index < count; index++) {
    const p3 = index * 3;
    const qx = Math.round(posArr[p3] * 1e4);
    const qy = Math.round(posArr[p3 + 1] * 1e4);
    const qz = Math.round(posArr[p3 + 2] * 1e4);
    const key = ((qx + 32768) * 65536 + (qy + 32768)) * 65536 + (qz + 32768);
    let gid = lookup.get(key);
    if (gid === undefined) {
      gid = sumX.length;
      lookup.set(key, gid);
      sumX.push(normArr[p3]);
      sumY.push(normArr[p3 + 1]);
      sumZ.push(normArr[p3 + 2]);
      groupCounts.push(1);
    } else {
      sumX[gid] += normArr[p3];
      sumY[gid] += normArr[p3 + 1];
      sumZ[gid] += normArr[p3 + 2];
      groupCounts[gid]++;
    }
    vertexGroup[index] = gid;
  }
  for (let gid = 0; gid < sumX.length; gid++) {
    if (groupCounts[gid] > 1) {
      const len = Math.hypot(sumX[gid], sumY[gid], sumZ[gid]) || 1;
      sumX[gid] /= len;
      sumY[gid] /= len;
      sumZ[gid] /= len;
    }
  }
  for (let index = 0; index < count; index++) {
    const gid = vertexGroup[index];
    if (groupCounts[gid] > 1) {
      const p3 = index * 3;
      normArr[p3] = sumX[gid];
      normArr[p3 + 1] = sumY[gid];
      normArr[p3 + 2] = sumZ[gid];
    }
  }
  normal.needsUpdate = true;
  return input;
}
function upholsteryShell(
  parent: any,
  node: any,
  x2: number,
  y2: number,
  z: number,
  input: number,
  input2: number,
  input3: number,
  input4: number,
  input5: UpholsteryOptions = {},
) {
  const {
    seed = 1,
    loft = 0.016,
    axis = 1,
    rumple = 0.003,
    welt = 0.002,
    shape = null,
    align = 0,
    res = 10,
  } = input5;
  const geometry = new BoxGeometry(
    2,
    2,
    2,
    segmentCount(input, res),
    segmentCount(input2, res),
    segmentCount(input3, res),
  );
  const { position, normal, uv } = geometry.attributes;
  const entries = [input / 2, input2 / 2, input3 / 2];
  const value = Math.min(input4, ...entries.map((entry) => entry * 0.98));
  const tile = node.userData.tile || 0.41;
  const value2 = axis === 2 ? [0, 1] : axis === 1 ? [0, 2] : [2, 1];
  const [value22, value23] = value2;
  const random = seededRandom(18838 + Math.floor(seed * 1234));
  const entries2 = Array.from({ length: 12 }, (_entry, index) => [
    index % 2,
    index % 4 < 2 ? 1 : -1,
    random() * 1.77 - 0.885,
    0.028 + random() * 0.046,
    random() * 0.77 - 0.385,
    0.25 + random() * 0.75,
  ]);
  function callback(input6: [number, number, number]): [number, number, number] {
    const value3 = input6[value22];
    const value4 = input6[value23];
    const value5 = input6[axis];
    const input62 = input6.map((je, index) => je * entries[index]);
    const se = input62.map((je, entryIndex) =>
      clamp(je, -entries[entryIndex] + value, entries[entryIndex] - value),
    );
    const ue = input62.map((je, index) => je - se[index]);
    const xe = Math.hypot(...ue);
    const value6 = falloff(value3);
    const oe = falloff(value4);
    const value7 = falloff(value5);
    let te = 0;
    for (let [je, entries22, le, ae, re, ee] of entries2) {
      const de = je ? value3 : value4;
      const fe = je ? value4 : value3;
      const offset = 1 - entries22 * de;
      const Be = (fe - le - offset * re) / ae;
      te += ee * Math.exp(-offset * 5) * (0.63 * Math.exp(-square(Be * 0.43)) - 1.7 * Math.exp(-square(Be)));
    }
    const ce = Math.sin(10 * value3 + seed * 7 + 3 * value4) * Math.sin(7 * value4 + seed * 3 - 1.9 * value3);
    const Me =
      rumple *
      (0.6 * ce +
        Math.sin(7 * value3 * value4 + seed) +
        0.32 * Math.sin(21 * value4 - 8 * value3 + seed) +
        0.19 * Math.cos(value3 * 27 + 18 * value4) +
        1.48 * te);
    const he =
      Math.sqrt(Math.max(0, oe * value6)) *
      loft *
      (1 - 0.145 * Number(value5 < 0)) *
      (1 - 0.1 * Math.sin(value3 * 4 + seed + value4));
    const Ee = input62.map(
      (je, index) =>
        se[index] +
        (ue[index] / xe) *
          (value +
            Me +
            (index === axis
              ? he
              : 0.27 * loft * Math.sqrt(Math.max(0, value7 * (index === value22 ? oe : value6))))),
    ) as [number, number, number];
    Ee[axis] += rumple * (0.65 * value3 * value4 + 0.64 * Math.sin(seed + 3.8 * value3 + value4));
    if (shape) {
      shape(Ee, value3, value4, value5);
    }
    return Ee;
  }
  for (let index = 0; index < position.count; index++) {
    const entries3: [number, number, number] = [
      softCurve(position.getX(index)),
      softCurve(position.getY(index)),
      softCurve(position.getZ(index)),
    ];
    const entryIndex = Math.abs(normal.getX(index)) > 0.5 ? 2 : 0;
    const entryIndex2 = Math.abs(normal.getY(index)) > 0.5 ? 2 : 1;
    const offset = uv.getX(index) * 2 - 1;
    const se = uv.getY(index) * 2 - 1;
    uv.setXY(
      index,
      ((softCurve(offset) + 1) * entries[entryIndex]) / tile + 0.357 * seed,
      ((softCurve(se) + 1) * entries[entryIndex2]) / tile + 0.761 * seed,
    );
    const pt = callback(entries3);
    position.setXYZ(index, pt[0], pt[1], pt[2]);
  }
  const group = addGroup(parent, x2, y2, z);
  addMesh(group, weldNormals(geometry), node);
  if (welt) {
    const points: Array<[number, number, number]> = [];
    const thread = input5.thread || node;
    const align2 = Array.isArray(align) ? align : [align];
    const entries3 = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];
    for (let depth of align2) {
      points.length = 0;
      for (let se = 0; se < 4; se++)
        for (let ue = 0; ue < 20; ue++) {
          const xe = (softCurve(ue / 10 - 1) + 1) * 0.5;
          const entries4: [number, number, number] = [0, 0, 0];
          entries4[axis] = depth;
          entries4[value22] = entries3[se][0] * (1 - xe) + entries3[(se + 1) % 4][0] * xe;
          entries4[value23] = entries3[se][1] * (1 - xe) + entries3[(se + 1) % 4][1] * xe;
          points.push(callback(entries4));
        }
      addTube(group, thread, points, welt, true, 56, 5);
    }
  }
  return group;
}
function pillowShell(
  parent: any,
  node: any,
  x2: number,
  y2: number,
  z: number,
  input: number,
  input2: number,
  input3: number,
  x3 = 0,
  rotation = 0,
  z2 = 0,
  input4 = 0,
) {
  const group = addGroup(parent, x2, y2, z, rotation);
  group.rotation.order = "YXZ";
  group.rotation.x = x3;
  group.rotation.z = z2;
  const callback = seededRandom(Math.floor(8453 + input4 * 113));
  const entries = Array.from({ length: 17 }, (_entry, index) => [
    index % 2,
    index % 4 < 2 ? 1 : -1,
    callback() * 1.67 - 0.835,
    0.035 + 0.077 * callback(),
    0.5 + callback() * 0.8,
    callback() * 0.55 - 0.24,
    0.15 + callback() * 0.16,
  ]);
  const offset = callback() - 0.5;
  const offset2 = callback() * 0.9 + 0.2;
  const offset3 = callback() * 0.25 + 0.31;
  function callback2(input5: number, input6: number, input7: number): [number, number, number] {
    const value5 = Math.max(0, 1 - input5 * input5);
    const value6 = Math.max(0, 1 - input6 * input6);
    const offset4 = value5 * value6;
    const value7 = Math.pow(offset4, 0.359);
    let amount = 0;
    for (let [oe, entry, te, ce, Me, he, Ee] of entries) {
      const je = 1 - entry * (oe ? input5 : input6);
      const offset9 = ((oe ? input6 : input5) - te - he * je) / (ce + 0.082 * je);
      const le = Math.exp(-je / Ee) * Me;
      amount += (Math.exp(-offset9 * offset9 * 0.238) * 0.055 - 0.156 * Math.exp(-offset9 * offset9)) * le;
    }
    const offset5 =
      input5 *
        input *
        (0.485 - 0.032 * value6 + 0.011 * input6 + 0.011 * Math.cos(5 * input6 + input4) * value6) +
      0.017 * Math.sin(PI * input6 + input4) * value5;
    const offset6 =
      input2 *
      (input6 * (0.493 - 0.046 * value5 + 0.008 * Math.cos(input6 * 5 + input4)) * 1.015 -
        0.034 * offset4 +
        0.019 * Math.sin(4 * input5 + input4) * value6);
    const offset7 =
      (0.01 * Math.cos(23 * input5 + 7 * input6 + input4) +
        0.014 * Math.sin(14 * input6 - 4 * input5 + input4)) *
      (1 - 0.83 * offset4);
    const se =
      1 -
      0.044 * Math.sin(2.7 * input5 + 2 * input6 + input4) +
      0.065 * Math.cos(4 * input6 + 1.6 * input5 - input4);
    const ue = (input6 > 0.1 ? Math.pow(input6, 4) : 0) * Math.exp(-square((input5 - offset) / offset3));
    const xe = value7 * ((0.567 - 0.049 * input6) * se + 1.13 * amount + offset7);
    const offset8 =
      input3 *
      (input7 * xe +
        0.059 * input5 * input6 -
        0.077 * offset2 * Math.sin(input6 * 2.1 + input4) * value5 +
        0.032 * Math.sin(input5 * 5 + input4) * input6 -
        0.18 * ue);
    return [offset5, offset6 - 0.077 * input2 * ue, offset8];
  }
  const value = input > 0.6 ? 28 : 22;
  const value2 = input2 > 0.38 ? 22 : 18;
  const callback3 = (input5: number) => softCurve(2 * input5 - 1);
  const value3 = node.userData.tile ? input / node.userData.tile : 1;
  const value4 = node.userData.tile ? input2 / node.userData.tile : 1;
  const material = node.userData.backing ? matteMaterial(node.userData.backing) : node;
  for (let value5 of [-1, 1]) {
    const uv = addSurface(
      group,
      value5 < 0 ? material : node,
      value,
      value2,
      (input5, input6) => callback2(value5 * callback3(input5), callback3(input6), value5),
      value3,
      value4,
    ).geometry.attributes.uv;
    for (let index = 0; index < uv.count; index++)
      uv.setXY(
        index,
        (callback3(uv.getX(index) / value3) + 1) * 0.5 * value3,
        (callback3(uv.getY(index) / value4) + 1) * 0.5 * value4,
      );
  }
  const points: Array<[number, number, number]> = [];
  for (let index = 0; index < 4; index++)
    for (let index2 = 0; index2 < 24; index2++) {
      const value5 = callback3(index2 / 24);
      const [component, component2] = [
        [value5, -1],
        [1, value5],
        [-value5, 1],
        [-1, -value5],
      ][index];
      points.push(callback2(component, component2, 0));
    }
  addTube(group, material, points, node.userData.backing ? 0.005 : 0.0027, true, 64, 5);
  return group;
}
function knitMaterial(input: string, input2 = "basket") {
  const texture = cachedTexture("knit " + input2, () =>
    paintTexture(384, 384, (context, width, height) => {
      const random = seededRandom(7048);
      context.fillStyle = "#cfcac4";
      context.fillRect(0, 0, width, height);
      const amount = 32;
      const amount2 = 48;
      const offset = width / amount;
      const offset2 = height / amount2;
      const cosTilt = Math.cos(0.52);
      const sinTilt = Math.sin(0.52);
      for (let index = -1; index <= amount2; index++)
        for (let index2 = -1; index2 <= amount; index2++) {
          const offset3 = index2 * offset + random() - 0.5;
          const offset4 = index * offset2 + random() - 0.5;
          const value2 =
            input2 === "diamond"
              ? Math.abs(((index2 * 1.5 + index + 96) % 24) - 12) < 1.7 ||
                Math.abs(((index2 * 1.5 - index + 120) % 24) - 12) < 1.6
              : input2 === "rib"
                ? index2 % 5 === 0
                : ((index2 >> 2) + (index >> 2)) % 2 === 0;
          const value3 = value2 ? 1 : -1;
          for (let value4 of [-1, 1]) {
            const offset5 = offset3 + value4 * 0.21 * offset;
            const s = -value3 * value4 * sinTilt;
            for (let index3 = 0; index3 < 2; index3++) {
              context.setTransform(cosTilt, s, -s, cosTilt, offset5 - 0.32 * index3, offset4 - 0.64 * index3);
              context.beginPath();
              context.ellipse(0, 0, 3.45 - index3, 6.51 - index3, 0, 0, tau);
              const offset6 =
                (index3 ? 232 : 153) +
                random() * 24 +
                (value2 ? 10 : 0) +
                (input2 === "diamond" ? (value2 ? 7 : -7) : 0);
              const shade = offset6 | 0;
              context.fillStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
              context.fill();
            }
          }
        }
      context.setTransform(1, 0, 0, 1, 0, 0);
    }),
  );
  const texture2 = cachedTexture("knit relief " + input2, () => {
    const texture3 = paintTexture(384, 384, (context, width, height) => {
      const data = (texture.image as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height).data;
      const callback = (input3: number, input4: number) =>
        data[(((input4 + height) % height) * width + ((input3 + width) % width)) * 4] / 255;
      const random = seededRandom(296);
      const imageData = context.createImageData(width, height);
      for (let index = 0; index < height; index++)
        for (let index2 = 0; index2 < width; index2++) {
          const index3 = (index * width + index2) * 4;
          const offset =
            2.61 * (callback(index2 - 1, index) - callback(index2 + 1, index)) + random() * 0.46 - 0.23;
          const offset2 =
            2.61 * (callback(index2, index + 1) - callback(index2, index - 1)) + random() * 0.46 - 0.23;
          const offset3 = 127 / Math.hypot(1, offset, offset2);
          imageData.data[index3] = 128 + offset * offset3;
          imageData.data[index3 + 1] = 128 + offset2 * offset3;
          imageData.data[index3 + 2] = 128 + offset3;
          imageData.data[index3 + 3] = 255;
        }
      context.putImageData(imageData, 0, 0);
    });
    texture3.colorSpace = NoColorSpace;
    return texture3;
  });
  const value = input2 === "diamond" ? 0.85 : 0.754;
  const material = cachedMaterial("Knitted " + input2 + " " + input, {
    color: new Color(input).multiplyScalar(1.297),
    map: texture,
    roughness: 0.947,
    normalMap: texture2,
    normalScale: new Vector2(value, value),
  });
  material.userData.tile = (input2 === "diamond" ? 0.395 : input2 === "rib" ? 0.471 : 0.367) * 0.5;
  return material;
}
const pillow = pillowShell;
function cushion(
  input: any,
  input2: any,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
  input7: number,
  input8: number,
  seed = 5,
) {
  return upholsteryShell(
    input,
    input2,
    input3,
    input4,
    input5,
    input6,
    input7,
    input8,
    Math.min(0.06, input7 * 0.36),
    {
      seed,
      loft: 0.013,
      rumple: 0.0019,
      align: [-0.64, 0.67],
      welt: 0.0028,
    },
  );
}
function drapedBlanket(parent: any, input: number, input2: number, input3: number, input4: number): void {
  const material = knitMaterial("#e0e4e6", "rib");
  const value = doubleSided(material);
  const material2 = fabricMaterial("#dddfe3");
  const callback = (input5: number, input6: number): [number, number] => [
    Math.min(0, input5) + input6 * Math.sin(clamp(input5 / input6, 0, PI / 2)),
    Math.max(0, input5 - (input6 * PI) / 2) + input6 * (1 - Math.cos(clamp(input5 / input6, 0, PI / 2))),
  ];
  const callback2 = (input5: number, input6: number): [number, number, number] => {
    const offset = input5 * 1.114 - 0.137;
    const offset2 = input6 * (input4 + 0.336) - input4;
    const [component, component2] = callback(-offset, 0.056);
    const [component3, component4] = callback(
      offset2 + 0.104 * (0.69 - input5) - 0.041 * input5 ** 3 + 0.029 * Math.sin(input5 * 9.3),
      0.094,
    );
    const callback3 = (input7: number, input8: number, input9: number) =>
      Math.exp(-((input7 - input8) ** 2) / (input9 * input9));
    let offset3 = input - input3 * 0.5 + 0.027 - component;
    const value2 = Math.min(1, Math.max(0, (offset3 - input + input3 * 0.5) / input3));
    const offset4 =
      0.032 * callback3(input5, 0.803 - 0.042 * input6, 0.042) +
      0.023 * callback3(input5, 0.294 + 0.047 * input6, 0.04) +
      0.019 * callback3(input5, 0.441 - 0.112 * input6, 0.072) -
      0.006 * callback3(input5, 0.64 + 0.067 * input6, 0.09) +
      0.028 * callback3(input6, 0.128 + 0.08 * input5, 0.051) +
      0.017 * callback3(input6, 0.286 - 0.16 * input5, 0.078);
    const offset5 =
      0.004 * Math.sin(input5 * 49 + input6 * 7) +
      0.0035 * Math.sin(11 * input6 - input5 * 26) +
      0.003 * Math.cos(17 * input5 + 23 * input6);
    let clampedValue = clamp((input2 + component3 - 0.441) / 0.29, 0, 1);
    clampedValue *= clampedValue * (3 - 2 * clampedValue);
    const offset6 = offset - input3 + 0.046 + 0.011 * Math.sin(9.6 * input6);
    const [component5, component6] = callback(offset6, 0.057);
    const value3 = Math.min(component4, component2);
    const value4 = Math.min(component4, component6);
    offset3 +=
      (component5 - offset6) * clampedValue +
      component6 * clampedValue * (0.055 + 0.126 * Math.sin(input6 * 25.62));
    offset3 += value4 * 0.357;
    let offset7 =
      0.536 +
      0.008 * Math.cos(3.16 * (value2 - 0.5)) +
      0.012 * (1 - input6) * Math.sin(4 * value2) +
      offset4 +
      offset5 +
      0.042 * component4 * Math.sin(input5 * 43) -
      Math.max(component2, component4) -
      0.057 * value3;
    offset3 -=
      0.7 * value3 +
      0.023 * Math.cos(input6 * 6.1) * (1 - clampedValue * Math.min(1, component6 * 19)) +
      component2 * 0.128;
    offset7 -= clampedValue * component6 * (1 + 0.097 * Math.sin(input6 * 26 + input5 * 3.5)) - 0.56 * value4;
    return [
      offset3,
      offset7,
      input2 +
        component3 +
        0.44 * value3 +
        0.32 * value4 +
        0.012 * Math.cos(16 * input5 + 4 * input6) +
        0.016 * (1 - 2 * input5) * input6 +
        0.107 * component4 +
        0.086 * component4 * Math.sin(input5 * 28) +
        0.4 * offset4,
    ];
  };
  addSurface(parent, value, 42, 44, (input5, input6) => callback2(input5, 1 - input6), 4.86, 5.43);
  for (let index = 0; index < 4; index++) {
    const callback3 = (input5: number): [number, number, number] =>
      [callback2(input5, 1), callback2(input5, 0), callback2(0, input5), callback2(1, input5)][index];
    addTube(
      parent,
      material2,
      Array.from({ length: 36 }, (_entry, index2) => callback3(index2 / 35)),
      index === 0 ? 0.0054 : 0.0038,
      false,
      48,
      5,
    );
  }
  const random = seededRandom(43);
  for (let index = 0; index < 48; index++) {
    const start = callback2((index + 0.5) / 48, 1);
    const end: [number, number, number] = [
      start[0] + 0.015 * random() - 0.006,
      start[1] - 0.031 + random() * 0.016,
      start[2] + random() * 0.015,
    ];
    addRod(parent, material2, start, end, 0.00134, 84e-5, 5);
  }
}

export { upholsteryShell, knitMaterial, pillow, cushion, drapedBlanket };
