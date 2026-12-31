import { Color, DoubleSide } from "three";
import { PI, tau } from "../math.ts";
import { gltfScenes, textures, seededRandom, mixHex } from "../materials/textures.ts";
import {
  cachedMaterial,
  matteMaterial,
  polishedMetal,
  brassMaterial,
  fabricMaterial,
  doubleSided,
  oakMaterial,
} from "../materials/library.ts";
import {
  addGroup,
  addBox,
  addCylinder,
  addEllipsoid,
  addDisc,
  addRod,
  addTube,
  addLathe,
  addVessel,
  addSurface,
} from "../geometry/primitives.ts";
import { contactShadow } from "../materials/contact-shadows.ts";

const leafProfiles = [
  [0.537, 0.207],
  [0.485, 0.182],
  [0.522, 0.125],
  [0.489, 0.099],
];
function leafBlade(
  parent: any,
  leafProfileIndex: number,
  input: [number, number, number],
  y2: number,
  x: number,
  input2: number,
  input3: number,
  z: number,
  index = 0,
) {
  const [leafProfile, leafProfile2] = leafProfiles[leafProfileIndex];
  const offset = leafProfileIndex < 2;
  const group = addGroup(parent, ...input, y2);
  group.rotation.order = "YXZ";
  group.rotation.x = x;
  group.rotation.z = z;
  const value = ["#e0f5d5", "#fcfff0", "#b2cdad", "#e8ffde", "#f7ecc1"][index];
  const material = cachedMaterial("Leaves " + index, {
    map: textures.leaves,
    color: new Color(value).multiplyScalar(offset ? 0.983 : 1.018),
    alphaTest: 0.46,
    roughness: 0.49,
    side: DoubleSide,
  });
  const mesh = addSurface(group, material, offset ? 16 : 5, offset ? 18 : 7, (input4, input5) => {
    const offset2 = (input4 - leafProfile) * input2;
    const offset3 = 1 - input5 - leafProfile2;
    const offset4 = Math.abs(offset2) / input2;
    const offset5 =
      input3 *
      (0.024 * (1 - Math.exp(-offset4 * 34)) +
        0.116 * Math.sin(offset3 * PI * 1.39) -
        0.282 * offset3 * offset3 -
        0.376 * offset4 * offset4 +
        0.026 * Math.sin(11 * offset3 + 2 * y2) * offset4);
    const offset6 =
      input3 * (offset3 - 0.076 * offset3 * offset3 + 0.013 * offset4 * Math.cos(y2 + input4 * 13));
    return [offset2 + 0.044 * input3 * offset3 * offset3 * Math.sin(2 * y2), offset5, offset6];
  });
  const uv = mesh.geometry.attributes.uv;
  for (let index2 = 0; index2 < uv.count; index2++) {
    const value2 = uv.getX(index2);
    const value3 = uv.getY(index2);
    uv.setXY(
      index2,
      ((leafProfileIndex % 2) + 0.013 + value2 * 0.974) * 0.5,
      (leafProfileIndex < 2 ? 0.5 : 0) + (0.013 + value3 * 0.974) * 0.5,
    );
  }
  return mesh;
}
function smallPlant(parent: any, x: number, y: number, z: number, input: string): void {
  const parent2 = addGroup(parent, x, y, z);
  const material = matteMaterial(input, 0.375);
  const material2 = matteMaterial("#515b2c", 0.697);
  addLathe(parent2, material, 0, 0, 0, [
    [0, 0],
    [0.077, 0],
    [0.087, 0.009],
    [0.092, 0.155],
    [0.085, 0.183],
    [0.078, 0.186],
    [0.077, 0.143],
  ]);
  for (let index = 0; index < 4; index++)
    addDisc(parent2, material, 0, 0.026 + index * 0.045, 0, 0.078 + index * 0.002, 0.0215, 38);
  addCylinder(parent2, "#463221", 0, 0.172, 0, 0.077, 0.013);
  const entries = [
    [0.158, 0.584, 0.238, 0.468, 0.416, 1.034, 0.063, 0],
    [-0.136, 0.517, 0.185, 1.149, 0.396, 1.051, -0.334, 0],
    [0.198, 0.489, -0.235, 1.566, 0.376, 1.04, -0.213, 0],
    [-0.08, 0.427, -0.14, 3.235, 0.308, 0.437, 0.382, 0],
    [-0.114, 0.672, -0.008, 1.23, 0.337, 0.755, -0.211, 1],
    [-0.012, 0.446, -0.008, 2.615, 0.273, 0.856, 0.17, 0],
  ];
  for (let [
    component,
    [component2, component3, component4, component5, component6, component7, component8, component9],
  ] of entries.entries()) {
    addTube(
      parent2,
      material2,
      [
        [component * 0.003 - 0.01, 0.16, 0],
        [0.18 * component2, 0.179 + (component3 - 0.18) * 0.42, component4 * 0.16],
        [component2 * 0.695, component3 - 0.058, component4 * 0.694],
        [component2, component3, component4],
      ],
      0.0031 + (component % 2) * 8e-4,
      false,
      19,
      6,
    );
    leafBlade(
      parent2,
      component9,
      [component2, component3, component4],
      component5,
      component7,
      component6 * 0.972,
      component6,
      component8,
      component9 ? 2 : 1,
    );
  }
}
function sprigBouquet(parent: any, x: number, y: number, z: number, index: number): void {
  const parent2 = addGroup(parent, x, y, z);
  const callback = seededRandom(864 + index * 19);
  const material = matteMaterial(["#555050", "#6c7274", "#f2f2e9", "#efefec"][index], 0.56);
  const material2 = matteMaterial("#81824e", 0.69);
  const material3 = oakMaterial("#cf995c");
  const value = [0.129, 0.097, 0.115, 0.145][index];
  const value2 = [0.052, 0.047, 0.072, 0.056][index];
  if (index === 0) {
    for (let value4 of [-1, 1])
      addBox(parent2, material3, 0.041 * value4, 0.017, 0, 0.019, 0.034, 0.066, 0.003);
    addBox(parent2, material3, 0, 0.045, 0, 0.104, 0.026, 0.102, 0.004);
  }
  const y2 = index === 0 ? 0.058 : 0;
  if (index === 2) {
    for (let index2 = 0; index2 < 2; index2++)
      addDisc(parent2, material, 0, 0.03 + index2 * 0.055, 0, 0.054, 0.027);
    addCylinder(parent2, material, 0, 0.051, 0, 0.061, 0.064);
  } else {
    addLathe(
      parent2,
      material,
      0,
      y2,
      0,
      [
        [0, 0],
        [value2 * 0.757, 0],
        [value2 * 0.794, 0.008],
        [value2, value - y2 - 0.004],
        [value2 * 0.969, value - y2],
        [value2 * 0.848, value - y2],
        [value2 * 0.795, value - y2 - 0.008],
        [value2 * 0.77, value - y2 - 0.031],
      ],
      36,
    );
    if (index < 2)
      for (let index2 = 0; index2 < 20; index2++) {
        const offset = (index2 * tau) / 20;
        const radius = index === 0 ? 0.00171 : 0.00152;
        addRod(
          parent2,
          material,
          [value2 * 0.795 * Math.sin(offset), y2 + 0.003, value2 * 0.795 * Math.cos(offset)],
          [value2 * Math.sin(offset), value - 0.003, value2 * Math.cos(offset)],
          radius,
          radius,
          4,
        );
      }
  }
  addCylinder(parent2, "#30231d", 0, value - 0.019, 0, value2 * 0.817, 0.009);
  const random = seededRandom(16 + index);
  for (let index2 = 0; index2 < 14; index2++) {
    const offset = Math.sqrt(random()) * value2 * 0.737;
    const offset2 = random() * tau;
    const radiusX = 0.00125 + 0.00225 * random();
    addEllipsoid(
      parent2,
      ["#37261f", "#5e4734", "#8f7a65", "#31241d"][index2 % 4],
      offset * Math.cos(offset2),
      value - 0.014,
      offset * Math.sin(offset2),
      radiusX,
      radiusX * 0.669,
      radiusX * 1.22,
      5,
    );
  }
  contactShadow(parent2, 0, 0, value2 * 2.59, value2 * 2.58, 0.001, 0.25, 3);
  const value3 = [6, 7, 3, 5][index];
  for (let index2 = 0; index2 < value3; index2++) {
    const offset = index2 * 2.4 + index * 0.74;
    const sinAngle = Math.sin(offset);
    const cosAngle = Math.cos(offset);
    let offset2 = (0.063 + callback() * 0.078) * (index === 3 ? 1.47 : 1.17);
    let offset3 = 0.019 + callback() * (index === 3 ? 0.038 : 0.081);
    if (index === 2 && index2 === 1) {
      offset2 = 0.131;
      offset3 = 0.079;
    }
    if (index === 0 && index2 === 1) {
      offset2 = 0.03;
      offset3 = 0.151;
    }
    const callback2 = (input: number): [number, number, number] => [
      sinAngle * input * offset3,
      value - 0.024 + input * offset2 + 0.026 * Math.sin(input * PI),
      cosAngle * input * offset3,
    ];
    addTube(
      parent2,
      material2,
      [callback2(0), callback2(0.4), callback2(0.7), callback2(1)],
      0.0018,
      false,
      10,
      5,
    );
    const value4 = index === 3 ? 0.063 : index === 2 ? 0.079 : 0.066;
    for (let index3 = 0; index3 < 3; index3++) {
      const offset4 = offset + (index3 === 0 ? 1.321 : index3 === 1 ? -1.36 : callback() * 0.46);
      const offset5 = value4 * (0.747 + callback() * 0.55);
      leafBlade(
        parent2,
        index === 0 || (index === 2 && index3 === 1) ? 2 : 3,
        callback2(0.413 + index3 * 0.29),
        offset4,
        index3 < 2 ? 0.33 * callback() - 0.496 : offset3 > 0.092 ? 0.571 : -0.848,
        offset5 * (0.559 + callback() * 0.374),
        offset5,
        callback() * 0.843 - 0.421,
        index === 0 ? 3 : 1,
      );
    }
    if (index === 1 && index2 % 2 === 0) {
      const value5 = callback2(1);
      const material4 = matteMaterial("#fcf6d9");
      const material5 = matteMaterial("#d5b356");
      for (let index3 = 0; index3 < 11; index3++) {
        const rotation = index3 * 2.4;
        const offset4 = index3 / 11;
        const offset5 = 0.024 * Math.sqrt(offset4);
        const group = addGroup(
          parent2,
          value5[0] + Math.cos(rotation) * offset5,
          value5[1] + 0.026 * (1 - offset4),
          value5[2] + Math.sin(rotation) * offset5,
          rotation,
        );
        for (let index4 = 0; index4 < 4; index4++) {
          const group2 = addGroup(group, 0, 0, 0, PI * index4 * 0.5);
          const ellipsoid = addEllipsoid(group2, material4, 0, 0.004, 0.006, 0.006, 0.0028, 0.009, 6);
          ellipsoid.rotation.x = -0.533;
        }
        addEllipsoid(group, material5, 0, 0.006, 0, 0.0036, 0.0036, 0.0036, 6);
      }
    }
  }
}
function blossomVase(parent: any, x: number, y: number, z: number, input: any): void {
  const parent2 = addGroup(parent, x, y, z);
  const callback = seededRandom(1953);
  parent2.scale.set(1.033, 1.115, 1.083);
  const material = matteMaterial("#f4f3eb", 0.295);
  addLathe(
    parent2,
    material,
    0,
    0,
    0,
    [
      [0, 0],
      [0.076, 0],
      [0.089, 0.006],
      [0.108, 0.018],
      [0.125, 0.039],
      [0.131, 0.062],
      [0.128, 0.078],
      [0.122, 0.082],
      [0.118, 0.077],
      [0.122, 0.052],
      [0.097, 0.025],
      [0.052, 0.018],
      [0, 0.018],
    ],
    52,
  );
  addCylinder(parent2, "#383824", 0, 0.063, 0, 0.12, 0.016);
  contactShadow(parent2, 0, 0, 0.32, 0.282, 85e-5, 0.314, 2);
  const material2 = matteMaterial("#4f5a36");
  const value = [input.pop, "#972e56", "#8a3959", "#f4e4cc", "#bcc490", "#ce6784", "#f2dce1", "#80704b"].map(
    (input2) => [matteMaterial(input2), matteMaterial(mixHex(input2, "#fff4e0", 0.251))],
  );
  for (let index = 0; index < 26; index++) {
    const offset = index * 2.4;
    const offset2 = 0.096 + callback() * 0.051;
    const sinAngle = Math.sin(offset);
    const cosAngle = Math.cos(offset);
    const end: [number, number, number] = [sinAngle * offset2, 0.101 + callback() * 0.061, cosAngle * offset2];
    addRod(parent2, material2, [sinAngle * 0.071, 0.058, cosAngle * 0.071], end, 0.00153, 0.001, 4);
    const offset3 = 0.064 + callback() * 0.05;
    leafBlade(
      parent2,
      3,
      end,
      offset,
      0.351 + callback() * 0.849,
      offset3 * 0.635,
      offset3,
      0.86 * callback() - 0.41,
      index % 3 === 1 ? 2 : 0,
    );
  }
  const material3 = matteMaterial("#c79b44");
  for (let index = 0; index < 18; index++) {
    const offset = index * 2.3999;
    const offset2 = 0.015 + 0.143 * Math.sqrt(index / 18);
    const x2 = Math.cos(offset) * offset2;
    const z2 = Math.sin(offset) * offset2;
    const y2 = 0.205 - 0.079 * Math.pow(offset2 / 0.164, 2) + callback() * 0.029;
    const group = addGroup(parent2, x2, y2, z2, -offset);
    addRod(parent2, material2, [x2 * 0.44, 0.049, z2 * 0.44], [x2, y2, z2], 0.002, 0.001, 4);
    group.rotation.order = "YXZ";
    group.rotation.z = -offset2 * 4.51;
    const value2 = value[[2, 0, 3, 1, 4, 2, 4, 0, 3, 5, 4, 1, 6, 2, 0, 4, 7][index % 17]];
    const offset3 = 4 + (index % 2);
    for (let index2 = 0; index2 < offset3; index2++) {
      const rotation = index2 * 2.4;
      const value3 = index2 === 0 ? 0 : 0.023 + callback() * 0.012;
      const group2 = addGroup(
        group,
        value3 * Math.sin(rotation),
        index2 === 0 ? 0.025 : callback() * 0.013,
        value3 * Math.cos(rotation),
        rotation,
      );
      group2.rotation.x = value3 * 21;
      const offset4 = 0.76 + 0.44 * callback();
      for (let index3 = 0; index3 < 5; index3++) {
        const group3 = addGroup(group2, 0, 0.001, 0, (index3 * tau) / 5 + callback() * 0.24);
        const x3 = -(callback() * 0.421 + 0.38);
        const material4 = value2[+(callback() > 0.62)];
        const ellipsoid = addEllipsoid(
          group3,
          material4,
          0,
          0.004 * offset4,
          0.008 * offset4,
          0.0078 * offset4,
          0.0025 * offset4,
          0.011 * offset4,
          5,
        );
        ellipsoid.rotation.x = x3;
        ellipsoid.rotation.z = callback() - 0.43;
      }
      addEllipsoid(
        group2,
        material3,
        0,
        0.009 * offset4,
        0,
        0.0038 * offset4,
        0.0031 * offset4,
        0.0039 * offset4,
        5,
      );
    }
  }
}
function flintVase(parent: any, x: number, y: number, z: number): void {
  const parent2 = addGroup(parent, x, y, z);
  const callback = seededRandom(931);
  const material = cachedMaterial("Flint vase", {
    color: "#c6c8c6",
    roughness: 0.136,
    metalness: 0.28,
    transparent: true,
    opacity: 0.276,
    depthWrite: false,
    side: DoubleSide,
  });
  addLathe(
    parent2,
    material,
    0,
    0,
    0,
    [
      [0, 0],
      [0.042, 0],
      [0.051, 0.006],
      [0.051, 0.231],
      [0.05, 0.235],
      [0.046, 0.235],
      [0.046, 0.013],
      [0, 0.013],
    ],
    36,
  );
  addDisc(parent2, material, 0, 0.23, 0, 0.049, 0.003, 34);
  addDisc(parent2, material, 0, 0.009, 0, 0.05, 0.005, 34);
  for (let side of [0.103, 0.149, 0.192])
    addDisc(parent2, matteMaterial("#808071", 0.4, 0.297), 0, side, 0, 0.05, 0.002, 34);
  const material2 = matteMaterial("#464445", 0.88);
  const material3 = matteMaterial("#b9a267");
  const material4 = matteMaterial("#764c36");
  const material5 = matteMaterial("#ead698");
  for (let index = 0; index < 14; index++) {
    const offset = callback() * tau;
    const offset2 = (0.049 + callback() * 0.224) * Math.cos(offset);
    const offset3 = (0.051 + callback() * 0.218) * Math.sin(offset);
    const offset4 = 0.367 + callback() * 0.233;
    const entries: [number, number, number] = [callback() * 0.041 - 0.022, 0.008, callback() * 0.042 - 0.02];
    const material42 = index % 3 === 0 ? material4 : material3;
    const callback2 = (input: number): [number, number, number] => [
      offset2 * input + 0.02 * Math.sin(PI * input + offset),
      0.191 + (offset4 - 0.191) * input,
      offset3 * input + 0.014 * Math.sin(5 * input + index),
    ];
    addTube(
      parent2,
      material42,
      [entries, callback2(0), callback2(0.37), callback2(0.61), callback2(0.86), callback2(1)],
      index % 3 === 0 ? 0.00178 : 86e-5,
      false,
      12,
      4,
    );
    if (index % 3 === 0)
      for (let index2 = 0; index2 < 2; index2++) {
        const end: [number, number, number] = [
          offset2 + callback() * 0.039,
          offset4 - index2 * 0.093,
          offset3 + callback() * 0.041,
        ];
        addRod(parent2, material42, callback2(0.54 - index2 * 0.26), end, 0.001, 71e-5, 4);
        addEllipsoid(parent2, material2, ...end, 0.013, 0.017, 0.013, 8);
        for (let index3 = 0; index3 < 14; index3++) {
          const offset5 = index3 * 2.4;
          const offset6 = index3 * 0.14 - 0.95;
          const value = Math.sqrt(Math.max(0, 1 - offset6 * offset6));
          const end2: [number, number, number] = [
            end[0] + 0.016 * value * Math.sin(offset5),
            end[1] + 0.019 * offset6,
            end[2] + 0.016 * value * Math.cos(offset5),
          ];
          addRod(parent2, material2, end, end2, 9e-4, 0.0013, 3);
        }
      }
    else
      for (let index2 = 0; index2 < 6; index2++) {
        const offset5 = 0.223 + 0.118 * index2;
        const start = callback2(offset5);
        const offset6 = callback() * tau;
        const end: [number, number, number] = [
          start[0] + Math.sin(offset6) * 0.074,
          start[1] + callback() * 0.113,
          start[2] + Math.cos(offset6) * 0.066,
        ];
        addRod(parent2, material3, start, end, 58e-5, 27e-5, 3);
        for (let index3 = 1; index3 < 4; index3++) {
          const end2 = end.map(
            (input, index4) => input * index3 * 0.3 + start[index4] * (1 - index3 * 0.3),
          ) as [number, number, number];
          const end3: [number, number, number] = [
            end2[0] + 0.026 * callback() - 0.013,
            end2[1] + 0.023 * callback(),
            end2[2] + 0.022 * callback() - 0.011,
          ];
          addRod(parent2, material3, end2, end3, 49e-5, 23e-5, 3);
          addEllipsoid(
            parent2,
            index3 % 2 ? material5 : material3,
            ...end3,
            0.00193,
            0.0037,
            0.0019,
            4,
          ).rotation.z = 0.77;
        }
      }
  }
  contactShadow(parent2, 0, 0, 0.164, 0.152, 0.0011, 0.247, 2);
}
function grainStrokes(
  context: CanvasRenderingContext2D,
  input: string,
  input2: number,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
): void {
  const callback = seededRandom(57003 + input6 * 2027);
  if (callback() < 0.36) return;
  const offset = callback() < 0.5;
  const offset2 = 0.18 + callback() * 0.72;
  const offset3 = (callback() - 0.5) * 0.71;
  const offset4 = callback() * tau;
  const offset5 = 0.16 + callback() * 0.75;
  const offset6 = 0.035 + 0.079 * callback();
  const offset7 = 0.81 + callback() * 0.37;
  context.save();
  context.translate(input2, input3 + (offset ? input5 : 0));
  context.scale(input4, offset ? -input4 : input4);
  const offset8 = input5 / input4;
  context.beginPath();
  context.rect(0.006, 0.005, 0.988, offset8 - 0.01);
  context.clip();
  const offset9 = input === "color";
  const offset10 = input === "grain";
  context.lineCap = "round";
  context.lineJoin = "round";
  const callback2 = (globalAlpha: number, input7 = false, input8?: Path2D): void => {
    context.globalAlpha = globalAlpha;
    context.strokeStyle = offset9
      ? input7
        ? "#fff2db"
        : "#6a4226"
      : offset10
        ? input7
          ? "#b282fb"
          : "#4a80fa"
        : input7
          ? "#d4d4d4"
          : "#606060";
    if (input8) {
      context.stroke(input8);
    } else {
      context.stroke();
    }
  };
  for (let index = 0; index < 13; index++) {
    const offset11 = offset5 * offset8 + index * 0.296 + (callback() - 0.5) * 0.135;
    const offset12 = offset6 * (0.78 + callback() * 0.5);
    const offset13 = (callback() - 0.5) * 0.031;
    const context2 = new Path2D();
    for (let index2 = -54; index2 <= 54; index2 += 2) {
      const offset14 = index2 / 22;
      const offset15 = offset14 * offset14;
      const y2 = offset11 - offset15;
      const offset16 = offset2 + offset3 * (y2 / offset8 - 0.5);
      const offset17 =
        0.019 * Math.sin(y2 * 2.17 + offset4) +
        0.009 * Math.sin(y2 * 4.34 + offset4) +
        0.003 * Math.sin(y2 * 13.2) +
        0.0025 * (callback() - 0.5);
      const x2 =
        offset16 + offset17 + offset13 + offset14 * offset12 * (1 + 0.19 * Math.sin(y2 * 1.15 + offset4));
      if (index2 === -54) {
        context2.moveTo(x2, y2);
      } else {
        context2.lineTo(x2, y2);
      }
    }
    const lineWidth = 0.006 + callback() * 0.009;
    context.lineWidth = 0.034;
    callback2(0.024 * offset7, false, context2);
    context.lineWidth = lineWidth;
    callback2((0.059 + 0.045 * callback()) * offset7, false, context2);
    context.save();
    context.translate(0.013, 0);
    context.lineWidth = 0.008;
    callback2(0.078, true, context2);
    context.restore();
  }
  if (offset9) {
    const lightFlecks = new Path2D();
    const darkFlecks = new Path2D();
    for (let index = 0; index < 48; index++) {
      const x2 = 0.042 + callback() * 0.91;
      const y2 = callback() * offset8;
      const targetPath = callback() > 0.37 ? lightFlecks : darkFlecks;
      targetPath.moveTo(x2, y2);
      targetPath.lineTo(x2 + (callback() - 0.5) * 0.007, y2 + 0.016 + 0.101 * callback());
    }
    context.lineWidth = 0.008;
    callback2(0.078, true, lightFlecks);
    callback2(0.078, false, darkFlecks);
  }
  context.restore();
}
function vase(parent: any, x: number, y: number, z: number, input: number, input2 = "#e5ded2", index = 0) {
  const group = addGroup(parent, x, y, z);
  group.scale.setScalar(input);
  const entries: Array<Array<[number, number]>> = [
    [
      [0, 0],
      [0.28, 0],
      [0.32, 0.025],
      [0.41, 0.12],
      [0.47, 0.26],
      [0.48, 0.51],
      [0.46, 0.67],
      [0.37, 0.77],
      [0.2, 0.86],
      [0.165, 0.91],
      [0.165, 0.985],
      [0.16, 1],
      [0.134, 0.997],
      [0.136, 0.91],
      [0.175, 0.824],
    ],
    [
      [0, 0],
      [0.22, 0],
      [0.24, 0.04],
      [0.29, 0.77],
      [0.27, 0.97],
      [0.25, 1],
      [0.206, 1],
      [0.207, 0.9],
      [0.2, 0.87],
    ],
    [
      [0, 0],
      [0.21, 0],
      [0.27, 0.043],
      [0.39, 0.42],
      [0.385, 0.46],
      [0.21, 0.69],
      [0.167, 0.78],
      [0.16, 0.98],
      [0.15, 1],
      [0.128, 1],
      [0.126, 0.77],
    ],
  ];
  const material = matteMaterial(input2, 0.31);
  addLathe(group, material, 0, 0, 0, entries[index], index === 2 ? 8 : 36);
  addCylinder(group, "#594830", 0, 0.868, 0, index === 1 ? 0.215 : 0.147, 0.003);
  return group;
}
function flowerBouquet(parent: any, x: number, y: number, z: number, input: any, input2 = 1, input3 = false): void {
  const parent2 = addGroup(parent, x, y, z, 0.2);
  parent2.scale.setScalar(input2);
  const callback = seededRandom(92);
  if (input3) {
    vase(parent2, 0, 0, 0, 0.254, input.ivory, 2);
    for (let index = 0; index < 18; index++) {
      const offset = callback() * tau;
      const offset2 = 0.024 + callback() * 0.158;
      const offset3 = 0.418 + callback() * 0.223;
      const offset4 = Math.cos(offset) * offset2;
      const offset5 = Math.sin(offset) * offset2;
      const material = matteMaterial(["#b39268", "#d0b88c", "#e1ca93", "#614c30"][index % 4]);
      addRod(parent2, material, [0, 0.207, 0], [offset4, offset3, offset5], 0.002, 0.0015, 5);
      for (let index2 = 0; index2 < 4; index2++) {
        const offset6 = 0.74 + index2 * 0.063;
        const ellipsoid = addEllipsoid(
          parent2,
          material,
          offset4 * offset6,
          0.207 + (offset3 - 0.207) * offset6,
          offset5 * offset6,
          0.012,
          0.038,
          0.012,
          7,
        );
        ellipsoid.rotation.z = -offset4 * 2.86 + Math.sin(index2 * 4) * 0.32;
        ellipsoid.rotation.x = offset5 * 2.24;
      }
    }
    return;
  }
  vase(parent2, 0, 0, 0, 0.159, input.ivory);
  const value = ["#576338", "#678046", "#40562b", "#8d985d"].map((input4) => matteMaterial(input4));
  const entries = [input.pop, input.accent, "#fff8e7", "#bb5375", "#f7e7df"];
  for (let index = 0; index < 26; index++) {
    const offset = index * 2.4;
    const offset2 = 0.02 + Math.sqrt(index / 26) * 0.143;
    const y2 = 0.317 - 0.104 * Math.pow(offset2 / 0.16, 2) + 0.048 * callback();
    const x2 = offset2 * Math.cos(offset);
    const z2 = offset2 * Math.sin(offset);
    addRod(parent2, value[0], [0, 0.129, 0], [x2, y2, z2], 0.0025, 0.0019, 5);
    const group = addGroup(parent2, x2 * 0.92, y2 - 0.038, z2 * 0.92, -offset);
    const ellipsoid = addEllipsoid(group, value[index % 4], 0.009, -0.007, 0, 0.068, 0.01, 0.023, 8);
    ellipsoid.rotation.z = callback() * 0.8 - 0.57;
    ellipsoid.rotation.x = callback() * 0.77;
    if (index % 4 === 3) continue;
    const group2 = addGroup(parent2, x2, y2, z2, -offset);
    group2.rotation.z = -offset2 * 4;
    const entry = entries[index % 5];
    const material = matteMaterial(entry);
    for (let index2 = 0; index2 < 6; index2++) {
      const offset3 = (index2 * tau) / 6;
      const ellipsoid2 = addEllipsoid(
        group2,
        material,
        0.017 * Math.cos(offset3),
        0.006,
        0.017 * Math.sin(offset3),
        0.021,
        0.009,
        0.014,
        7,
      );
      ellipsoid2.rotation.order = "YXZ";
      ellipsoid2.rotation.y = -offset3;
      ellipsoid2.rotation.z = 0.4;
    }
    addEllipsoid(group2, matteMaterial(mixHex(entry, "#b37934", 0.26)), 0, 0.013, 0, 0.016, 0.014, 0.016, 8);
  }
}
function floorPlant(
  parent: any,
  x: number,
  y: number,
  z: number,
  input: number,
  input2 = 0,
  input3 = "#eae5d9",
) {
  const parent2 = addGroup(parent, x, y, z, 0.21);
  const material = matteMaterial(input3, 0.47);
  if (input2 === 0) {
    parent2.scale.setScalar(input / 0.85);
    addLathe(parent2, material, 0, 0, 0, [
      [0, 0],
      [0.15, 0],
      [0.17, 0.018],
      [0.214, 0.272],
      [0.211, 0.301],
      [0.193, 0.311],
      [0.186, 0.288],
      [0.172, 0.24],
    ]);
    for (let index = 0; index < 4; index++)
      addDisc(parent2, material, 0, 0.057 + index * 0.066, 0, 0.166 + 0.01 * index, 0.032);
    addCylinder(parent2, "#4e3922", 0, 0.287, 0, 0.183, 0.01);
    const plantCopy = input > 0.43 ? gltfScenes.plant.clone(true) : null;
    if (plantCopy) {
      plantCopy.traverse((node: any) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.geometry.userData.shared = true;
        }
      });
      parent2.add(plantCopy);
    } else
      for (let index = 0; index < 13; index++) {
        const rotation = index * 2.4;
        const offset = 0.33 + (0.24 * (index % 4)) / 4;
        const group = addGroup(parent2, 0, 0.32, 0, rotation);
        const ellipsoid = addEllipsoid(
          group,
          matteMaterial(["#6c894f", "#4f6f46", "#879f61"][index % 3]),
          0.14,
          offset - 0.22,
          0,
          0.071,
          0.208,
          0.054,
          10,
        );
        ellipsoid.rotation.z = -0.3 - 0.9 * (index % 3) * 0.43;
        addRod(group, "#657f47", [0, -0.05, 0], [0.115, offset - 0.21, 0], 0.012);
      }
  } else {
    parent2.scale.setScalar(input / 1.55);
    addLathe(parent2, material, 0, 0, 0, [
      [0, 0],
      [0.137, 0],
      [0.149, 0.022],
      [0.192, 0.316],
      [0.19, 0.34],
      [0.18, 0.349],
      [0.167, 0.335],
      [0.151, 0.286],
    ]);
    addCylinder(parent2, "#564430", 0, 0.318, 0, 0.171, 0.018);
    const callback = seededRandom(431);
    const value = ["#3e6528", "#4e793c", "#708744", "#2f542c", "#626e32"].map((input4) =>
      doubleSided(matteMaterial(input4, 0.52)),
    );
    for (let index = 0; index < 6; index++) {
      const group = addGroup(parent2, 0, 0.285, 0, index * 2.4);
      const offset = 0.65 + callback() * 0.58;
      const offset2 = 0.11 + callback() * 0.19;
      addTube(
        group,
        "#77643b",
        [
          [0, 0, 0],
          [0.03, offset * 0.39, 0],
          [offset2 * 0.88, offset * 0.69, 0],
          [offset2, offset, 0],
        ],
        0.0059,
        false,
        12,
        5,
      );
      for (let index2 = 0; index2 < 15; index2++) {
        const rotation = index2 * 2.39;
        const offset3 = 0.43 + index2 * 0.038;
        const x2 = offset2 * (offset3 < 0.71 ? offset3 : 0.954);
        const group2 = addGroup(group, x2, offset3 * offset, 0, rotation);
        const offset4 = 0.108 + callback() * 0.129;
        const offset5 = 0.017 + callback() * 0.023;
        group2.rotation.z = 0.22 + callback() * 0.86;
        group2.rotation.x = callback() * 1.9 - 0.83;
        addRod(group2, "#46582b", [0, 0, 0], [offset4 * 0.48, 0.014, 0], 0.003, 0.0017, 5);
        addSurface(group2, value[(index + index2) % 5], 7, 2, (input4, input5) => [
          offset4 * (0.15 + input4),
          0.023 * Math.sin(PI * input4) - input4 * input4 * 0.03 + Math.abs(input5 - 0.5) * 0.017,
          (input5 * 2 - 1) * offset5 * Math.sin(PI * input4) ** 0.71,
        ]);
      }
    }
  }
  return parent2;
}
function bookStack(parent: any, x: number, y: number, z: number, input: any, rotation = -0.02, input2 = 3): number {
  const group = addGroup(parent, x, y, z, rotation);
  const entries = [input.ink, input.ivory, input.accent, input.pop];
  let y2 = 0;
  for (let index = 0; index < input2; index++) {
    const parent2 = addGroup(group, 0, y2, 0, index * 0.101);
    const width = 0.302 - index * 0.018;
    const depth = 0.204 - index * 0.012;
    const height = 0.031 + index * 0.003;
    const material = matteMaterial(entries[(index + input2) % 4]);
    addBox(parent2, "#ede5d2", 0.002, height / 2, 0, width - 0.01, height - 0.004, depth - 0.006);
    for (let y3 of [0, height]) addBox(parent2, material, 0, y3, 0, width, 0.0035, depth, 0.001);
    addBox(parent2, material, 0, height / 2, depth / 2 - 0.004, width, height, 0.009, 0.003);
    addBox(parent2, matteMaterial("#be9f6f"), 0, height / 2, depth / 2 + 0.001, width * 0.57, 0.003, 0.001);
    y2 += height + 0.004;
  }
  return y2;
}
function candle(parent: any, x: number, y: number, z: number, input: number): void {
  const material = brassMaterial();
  addLathe(
    parent,
    matteMaterial("#f4f0e8", 0.465),
    x,
    y,
    z,
    [
      [0, 0],
      [0.036, 0],
      [0.038, 0.004],
      [0.038, 0.068],
      [0.035, 0.079],
      [0.027, 0.088],
      [0.016, 0.096],
      [0, 0.099],
    ],
    28,
  );
  contactShadow(parent, x, z, 0.104, 0.104, y + 86e-5, 0.285, 2);
  addRod(parent, material, [x, y + 0.095, z], [x, y + input, z], 0.004);
  addVessel(parent, material, x, y + input, z, 0.077, 0.009, 0.002);
  addCylinder(parent, "#f9f6e8", x, y + input + 0.006, z, 0.071, 0.005);
}
function globeBulb(parent: any, x: number, y: number, z: number, radiusX: number) {
  const material = cachedMaterial("Porcelain diffuser", {
    color: "#fffdf7",
    emissive: "#fff0d4",
    emissiveIntensity: 0.47,
    roughness: 0.38,
  });
  const ellipsoid = addEllipsoid(parent, material, x, y, z, radiusX, radiusX, radiusX, 32);
  ellipsoid.userData.separate = true;
  ellipsoid.userData.lumens = radiusX < 0.075 ? 160 : radiusX < 0.1 ? 230 : 110;
  return ellipsoid;
}
function tableLamp(parent: any, input: any, input2 = 0, input3?: string | null): void {
  const material = input2 ? darkBronze : brassMaterial();
  addVessel(parent, material, 0, 0.021, 0, 0.148, 0.031);
  addRod(parent, material, [0, 0.03, 0], [0, 1.43, 0], 0.014);
  if (input2) {
    const material2 = fabricMaterial(input3 || input.ivory);
    const cylinder = addCylinder(parent, material2, 0, 1.47, 0, 0.187, 0.34, 0.302, 52);
    cylinder.userData.separate = true;
    cylinder.userData.lumens = 340;
    addDisc(parent, material, 0, 1.302, 0, 0.302, 0.003);
  } else {
    for (let value of [1, -1]) {
      addRod(parent, material, [0, 1.12 + value * 0.137, 0], [0.204 * value, 1.37 + value * 0.137, 0], 0.009);
      globeBulb(parent, 0.204 * value, 1.45 + value * 0.137, 0, 0.119);
    }
    globeBulb(parent, 0, 1.619, 0, 0.144);
  }
  contactShadow(parent, 0, 0, 0.51, 0.51, 0.014, 0.36, 2);
}
const darkBronze = polishedMetal("#38342d", 0.46);
function woodBowl(parent: any, x: number, y: number, z: number, input: any) {
  const group = addGroup(parent, x, y, z, 0.25);
  addBox(group, oakMaterial(input.wood), 0, 0.028, 0, 0.158, 0.056, 0.132, 0.009);
  const disc = addDisc(group, matteMaterial(input.accent, 0.29), 0, 0.151, 0, 0.105, 0.041);
  disc.rotation.x = 0.015;
  disc.scale.y = 1.28;
  addEllipsoid(group, brassMaterial(), 0.03, 0.086, 0.036, 0.052, 0.052, 0.052);
  return group;
}

export {
  smallPlant,
  sprigBouquet,
  blossomVase,
  flintVase,
  grainStrokes,
  vase,
  flowerBouquet,
  floorPlant,
  bookStack,
  candle,
  globeBulb,
  tableLamp,
  woodBowl,
};
