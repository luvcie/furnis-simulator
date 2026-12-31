import { outsideBoost } from "../renderer/reflections.ts";
import {
  BackSide,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  MeshBasicMaterial,
  MirroredRepeatWrapping,
  ShaderMaterial,
} from "three";
import { PI } from "../math.ts";
import { windowUniforms, outsideVisibilityGlsl } from "../lighting/window-visibility.ts";
import { textures, seededRandom, paintTexture } from "../materials/textures.ts";
import { addGroup, addMesh, mergeStatics, freezeStaticTree } from "../geometry/primitives.ts";
import { streetUniforms, streetLightChunk } from "../lighting/street-shadows.ts";

function paverTexture(input = false) {
  return paintTexture(512, 512, (context, width, height) => {
    const callback = seededRandom(input ? 25 : 69);
    context.fillStyle = input ? "#e2dbd4" : "#e2e2df";
    context.fillRect(0, 0, width, height);
    const value = input ? 18 : 5;
    const width2 = width / value;
    for (let index = 0; index < value; index++)
      for (let index2 = -1; index2 < value; index2++) {
        const x = (index2 + (index % 2) * 0.5) * width2;
        const y = index * width2;
        context.fillStyle = "rgba(84,71,64," + (0.013 + (input ? 0.108 : 0.122) * callback()) + ")";
        context.fillRect(x, y, width2, width2);
        context.fillStyle = input ? "#b6aea7" : "#cbc8c3";
        context.fillRect(x, y, width2, input ? 2.1 : 1.4);
        if (!input || index2 % 5 === 0) {
          context.fillRect(x, y, input ? 1.582 : 1.32, width2);
        }
        if (input)
          for (let index3 = 0; index3 < 8; index3++) {
            context.fillStyle = "rgba(72,54,40," + callback() * 0.099 + ")";
            context.fillRect(x, y + callback() * width2, width2, 1);
          }
      }
    for (let index = 0; index < 4000; index++) {
      const x = callback() * width;
      const y = callback() * height;
      const width3 = callback() * 2.6;
      context.fillStyle = "rgba(61,49,39," + callback() * 0.095 + ")";
      context.fillRect(x, y, width3, width3 * callback());
    }
  });
}
function brickTexture() {
  return paintTexture(512, 384, (context, width, height) => {
    const callback = seededRandom(76);
    context.fillStyle = "#a4988b";
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 32; index++)
      for (let index2 = -1; index2 < 15; index2++) {
        const offset = ((index2 + (index % 2) * 0.5) * width) / 15;
        const offset2 = (index * height) / 32;
        const offset3 = 112 + callback() * 63;
        context.fillStyle = "rgb(" + offset3 + "," + offset3 * 0.708 + "," + offset3 * 0.57 + ")";
        context.fillRect(offset + 0.5, offset2 + 0.4, width / 15 - 0.9, height / 32 - 0.75);
        for (let index3 = 0; index3 < 12; index3++) {
          context.fillStyle = callback() > 0.61 ? "rgba(225,192,154,.16)" : "rgba(76,63,51,.19)";
          context.fillRect(
            offset + 1 + callback() * 30,
            offset2 + callback() * 10,
            callback() * 3,
            callback() * 1.5,
          );
        }
      }
  });
}
function cityMaterial(name: string, map: any, noon: any, input = false) {
  const material = new MeshBasicMaterial({
    map,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: input ? 0.48 : 0,
  });
  if (input) {
    material.alphaToCoverage = true;
  }
  material.name = name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, streetUniforms, windowUniforms);
    shader.uniforms.outsideBoost = outsideBoost;
    shader.uniforms.noon = noon;
    shader.vertexShader =
      `varying vec3 cityPos;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
cityPos=(modelMatrix*vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      outsideVisibilityGlsl +
      streetLightChunk +
      shader.fragmentShader
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
if(!visibleOutside(cameraPosition,cityPos))discard;`,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      float haze=smoothstep(.0,92.,distance(cityPos,cameraPosition));
      float low=1.-.43*smoothstep(3.,18.,-cityPos.y);
      float sd=sunlight(cityPos);
      vec3 N=normalize(cross(dFdx(cityPos),dFdy(cityPos)));
      float facing=max(.0,dot(N,streetDirection));
      float warm=1.-smoothstep(.72,.98,noon.g);
      float sun=sd*(.25+.87*facing);
      vec3 sky=mix(vec3(.77,.827,.914),vec3(.68,.586,.567),warm);
      vec3 direct=mix(vec3(.707,.643,.501),vec3(1.33,.653,.215),warm);
      vec3 day=outgoingLight*low*(sky*(.90+.15*N.y)+direct*sun);
      vec3 hazeColor=mix(vec3(.742,.832,1.02),vec3(1.,.721,.508),warm);
      day=mix(day,hazeColor,.008+.074*haze);
      outgoingLight=(day+vec3(.008,.009,.012))*outsideBoost;
      #include <opaque_fragment>
    `,
        );
  };
  return material;
}
const colorCache = new Map<any, Color>();
function toColor(color: any): Color {
  return color?.isColor
    ? color
    : typeof color == "number"
      ? new Color(color, color, color)
      : (colorCache.has(color) || colorCache.set(color, new Color(color)), colorCache.get(color)!);
}
function createCityBuilder(
  parent: any,
  name: string,
  x2: number,
  y: number,
  z: number,
  rotation: number,
  input: Record<string, any>,
) {
  const group = addGroup(parent, x2, y, z, rotation, name);
  const lookup = new Map<string, { pos: number[]; uv: number[]; rgb: number[]; idx: number[] }>();
  function callback(
    input2: [number, number, number],
    input3: [number, number, number],
    input4: [number, number, number],
    input5: [number, number, number],
    input6: any = 1,
    input7 = "flat",
    input8: [number, number, number, number] = [0, 0, 1, 1],
    input9: number | number[] = 1,
  ): void {
    let value = lookup.get(input7);
    if (!value) {
      value = { pos: [], uv: [], rgb: [], idx: [] };
      lookup.set(input7, value);
    }
    const offset = value.pos.length / 3;
    const value2 = toColor(input6);
    value.pos.push(...input2, ...input3, ...input4, ...input5);
    value.uv.push(input8[0], input8[1], input8[2], input8[1], input8[2], input8[3], input8[0], input8[3]);
    for (let index = 0; index < 4; index++) {
      const input92 = Array.isArray(input9) ? input9[index] : input9;
      value.rgb.push(value2.r * input92, value2.g * input92, value2.b * input92);
    }
    value.idx.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }
  function callback2(
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6: number,
    input7: any,
    input8 = "flat",
    input9?: [number, number, number, number],
    input10: number | number[] = 1,
  ): void {
    callback(
      [input2, input4, input6],
      [input3, input4, input6],
      [input3, input5, input6],
      [input2, input5, input6],
      input7,
      input8,
      input9,
      input10,
    );
  }
  function callback3(
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6: number,
    input7: any,
    input8 = "flat",
    input9?: [number, number, number, number],
    input10: number | number[] = 1,
  ): void {
    callback(
      [input2, input5, input4],
      [input2, input5, input3],
      [input2, input6, input3],
      [input2, input6, input4],
      input7,
      input8,
      input9,
      input10,
    );
  }
  function top(
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6: number,
    input7: any,
    input8 = "flat",
    input9?: [number, number, number, number],
    input10: number | number[] = 1,
  ): void {
    callback(
      [input2, input6, input5],
      [input3, input6, input5],
      [input3, input6, input4],
      [input2, input6, input4],
      input7,
      input8,
      input9,
      input10,
    );
  }
  function box(
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6: number,
    input7: number,
    input8: any,
  ): void {
    const offset = input2 - input5 / 2;
    const offset2 = input2 + input5 / 2;
    const offset3 = input4 - input7 / 2;
    const offset4 = input4 + input7 / 2;
    const offset5 = input3 + input6;
    callback2(offset, offset2, input3, offset5, offset4, input8, "flat", void 0, 0.778);
    callback2(offset, offset2, input3, offset5, offset3, input8, "flat", void 0, 0.48);
    callback3(offset, offset3, offset4, input3, offset5, input8, "flat", void 0, 0.512);
    callback3(offset2, offset3, offset4, input3, offset5, input8, "flat", void 0, 0.925);
    top(offset, offset2, offset3, offset4, offset5, input8, "flat", void 0, 1.144);
  }
  function solid(
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6 = -18.64,
    input7 = "#83675a",
    input8 = false,
  ): void {
    const entries = [0.45, 0.45, 0.875, 0.875];
    for (let value of [input2, input3])
      callback3(
        value,
        -input5,
        0,
        input6,
        input4,
        1,
        "brick",
        [0, 0, input5 / 3.72, (input4 - input6) / 2.66],
        entries,
      );
    callback2(input2, input3, input6, input4, -input5, input7);
    if (!input8) {
      callback2(input2, input3, input6, input4, -0.17, input7);
    }
    top(input2, input3, -input5, 0, input4, "#e4e5ea", "slab", [0, 0, (input3 - input2) / 5, input5 / 5]);
  }
  function finish() {
    for (let [index, { pos: position, rgb, uv, idx }] of lookup) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(rgb, 3));
      geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
      geometry.setIndex(idx);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = addMesh(group, geometry, input[index], 0, 0, 0, false);
      mesh.name = input[index].name;
      mesh.receiveShadow = false;
      mesh.renderOrder = 15;
    }
    return group;
  }
  return { quad: callback, front: callback2, side: callback3, top, box, solid, finish, block: group };
}
type CityBuilder = ReturnType<typeof createCityBuilder>;
function hvacUnit(input: CityBuilder, input2: number, input3: number, input4 = 1): void {
  const { box, top, front } = input;
  top(
    input2 - 0.96 * input4,
    input2 + 0.649 * input4,
    input3 - 0.64 * input4,
    input3 + 0.842 * input4,
    0.016,
    "#87847e",
  );
  box(input2, 0.018, input3, 1.35 * input4, 0.087, 1.17 * input4, "#494646");
  box(input2, 0.101, input3, 1.144 * input4, 0.758 * input4, 1.028 * input4, "#bfbfbc");
  box(input2, 0.089 + 0.692 * input4, input3, 1.18 * input4, 0.082, 1.062 * input4, "#e0dfda");
  front(
    input2 - 0.48 * input4,
    input2 + 0.48 * input4,
    0.193,
    0.136 + 0.54 * input4,
    input3 + 0.519 * input4,
    "#55595a",
  );
  for (let index = 0; index < 6; index++)
    front(
      input2 - 0.47 * input4,
      input2 + 0.47 * input4,
      0.215 + 0.078 * index * input4,
      0.226 + 0.078 * index * input4,
      input3 + 0.525 * input4,
      "#9b9b99",
    );
  top(
    input2 - 0.352 * input4,
    input2 + 0.352 * input4,
    input3 - 0.35 * input4,
    input3 + 0.35 * input4,
    0.188 + 0.695 * input4,
    "#64666a",
  );
  for (let index = -3; index <= 3; index++)
    top(
      input2 - 0.34 * input4,
      input2 + 0.34 * input4,
      input3 + index * 0.082 * input4,
      input3 + index * 0.082 * input4 + 0.015,
      0.202 + 0.695 * input4,
      "#acaaa9",
    );
}
function balconyRails(input: CityBuilder, entries: number[]): void {
  for (let entry of entries) {
    const value = entry < 0 ? 1.6 : 5.72;
    for (let index = 0; index < 2; index++) {
      input.box(entry + index * 0.069, 0.097, -(value + 8) * 0.5, 0.042, 0.054, 8 - value, "#686865");
      input.box(entry + index * 0.069, 0.089, -value, 0.095, 0.393, 0.092, "#81827f");
    }
    for (let index = value + 0.334; index < 7.94; index += 0.833)
      input.box(entry + 0.04, 0.031, -index, 0.264, 0.082, 0.144, "#e0dfde");
  }
  input.box(0.63, 0.09, -7.931, 7.06, 0.057, 0.146, "#8f8e87");
}
function picketFence(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: number,
  input5 = false,
  input6 = 1.045,
): void {
  const text = "#373636";
  const offset = input3 - input2;
  const callback = (
    input7: number,
    input8: number,
    input9: number,
    input10: number,
    input11: number,
    input12: string,
  ) =>
    input5
      ? input.box(input4, input8, input7, input11, input10, input9, input12)
      : input.box(input7, input8, input4, input9, input10, input11, input12);
  for (let value2 of [0.11, input6])
    callback(0.5 * (input2 + input3), value2, offset, value2 > 0.9 ? 0.059 : 0.032, 0.042, text);
  const value = Math.ceil(offset / 0.127);
  for (let index = 0; index <= value; index++) {
    const offset2 = input2 + (offset * index) / value;
    const value2 = index % 11 === 0 || index === value;
    const value3 = value2 ? 0.042 : 0.017;
    if (value2) {
      callback(offset2, 0.023, value3, input6, value3, text);
    } else {
      if (input5) {
        input.side(input4, offset2 - value3 * 0.5, offset2 + value3 * 0.5, 0.117, input6, text);
      } else {
        input.front(offset2 - value3 * 0.5, offset2 + value3 * 0.5, 0.117, input6, input4, text);
      }
    }
  }
}
const towerBayEdges = [0, 368, 721, 1089, 1449, 1814, 2172];
const towerWindowColumns = [
  [71, 187, 300],
  [439, 550, 660],
  [795, 907, 1023],
  [1162, 1274, 1382],
  [1515, 1635, 1747],
  [1880, 1993, 2107],
];
const towerFloorBands = [
  [0, 113, 237, 270],
  [270, 314, 438, 471],
  [471, 523, 659, 724],
];
function brownstoneFacade(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: number,
  towerBayEdgeIndex: number,
  input5: number,
  callback: () => number,
  input6 = true,
): void {
  const { front, top, side, box: callback2, solid } = input;
  const towerBayEdge = towerBayEdges[towerBayEdgeIndex];
  const towerBayEdge2 = towerBayEdges[towerBayEdgeIndex + 1];
  const offset = input2 - input3 / 2;
  const callback3 = (input7: number) => offset + (input3 * (input7 - towerBayEdge)) / (towerBayEdge2 - towerBayEdge);
  const callback4 = (input7: number, input8: number, input9: number, input10: number): [number, number, number, number] => [
    input7 / 2172,
    1 - input10 / 724,
    input9 / 2172,
    1 - input8 / 724,
  ];
  const offset2 = 0.702 + callback() * 0.553;
  const offset3 = 9 + callback() * 6;
  const random = seededRandom(3113 + Math.round(offset3 * 2150 + input4 * 155 + input2));
  solid(offset, offset + input3, input4, offset3, -19, "#816355", true);
  let input42 = input4;
  for (let index = 0; index < input5; index++) {
    const [towerFloorBand, towerFloorBand2, towerFloorBand3, towerFloorBand4] =
      towerFloorBands[Math.min(index, 2)];
    const value = index === 0 ? 4.07 : 3.42;
    const callback5 = (input7: number) =>
      input42 - (value * (input7 - towerFloorBand)) / (towerFloorBand4 - towerFloorBand);
    const callback6 = (input7: number, input8: number, input9: number, input10: number, input11: number, se: number) => {
      if (!(input8 <= input7 || input9 >= input10)) {
        front(
          callback3(input7),
          callback3(input8),
          callback5(input10),
          callback5(input9),
          input11,
          offset2 * se,
          "house",
          callback4(input7, input9, input8, input10),
          [0.915, 0.912, 1, 1],
        );
      }
    };
    if (!input6 || index > 2)
      callback6(towerBayEdge + 1, towerBayEdge2 - 1, towerFloorBand, towerFloorBand4, 0, 1);
    else {
      callback6(towerBayEdge + 1, towerBayEdge2 - 1, towerFloorBand, towerFloorBand2, 0, 1);
      callback6(towerBayEdge + 1, towerBayEdge2 - 1, towerFloorBand3, towerFloorBand4, 0, 1);
      let offset6 = towerBayEdge + 1;
      for (let towerWindowColumn of towerWindowColumns[towerBayEdgeIndex]) {
        const offset7 = towerWindowColumn - 27;
        const offset8 = towerWindowColumn + 27;
        const value2 = callback3(offset7);
        const se = callback3(offset8);
        callback6(offset6, offset7, towerFloorBand2, towerFloorBand3, 0, 1);
        offset6 = offset8;
        callback6(offset7, offset8, towerFloorBand2, towerFloorBand3, -0.118, 0.789 + callback() * 0.493);
        if (random() > 0.802) {
          const ue = callback3(offset7 + 4.21);
          const xe = callback3(offset8 - 4.28);
          const offset9 = callback5(towerFloorBand2) - 0.092;
          const oe = offset9 - 0.159 - random() * 0.68;
          front(
            ue,
            xe,
            oe,
            offset9,
            -0.103,
            random() < 0.45 ? "#969390" : "#bdc5c6",
            "flat",
            void 0,
            [0.932, 0.833, 0.637, 0.864],
          );
          front(ue, xe, oe, oe + 0.048, -0.098, "#676567");
        }
        for (let ue of [value2, se])
          side(ue, -0.122, 0, callback5(towerFloorBand3), callback5(towerFloorBand2), "#473730");
        top(value2, se, -0.122, 0.02, callback5(towerFloorBand2), "#453b38");
        callback2(
          callback3(towerWindowColumn),
          callback5(towerFloorBand3) - 0.102,
          0.006,
          input3 * 0.205,
          0.114,
          0.309,
          "#b8a28a",
        );
        if (callback() > 0.9) {
          callback2(
            callback3(towerWindowColumn),
            callback5(towerFloorBand3) + 0.061,
            0.1,
            0.492,
            0.275,
            0.43,
            "#aeadab",
          );
        }
      }
      callback6(offset6, towerBayEdge2 - 1, towerFloorBand2, towerFloorBand3, 0, 1);
    }
    input42 -= value;
  }
  front(offset, offset + input3, -19.2, input42, -0.013, 1, "brick", [0, 0, input3 / 3.6, 2.15]);
  callback2(input2, input4 - 0.208, 0.012, input3 + 0.023, 0.28, 0.37, "#514944");
  callback2(input2, input4 + 0.053, -0.041, input3 + 0.05, 0.12, 0.51, "#bbb9b0");
  for (let value of [-1, 1])
    callback2(input2 + value * (input3 / 2 - 0.08), input4, -offset3 * 0.5, 0.14, 0.275, offset3, "#d2cbbe");
  const offset4 = 0.363 + callback() * 0.735;
  const offset5 = input2 + 0.985 * Math.cos(input4 * 2.62 + towerBayEdgeIndex * 7.1);
  if (towerBayEdgeIndex !== 4 && towerBayEdgeIndex !== 0) {
    callback2(offset5, input4, -offset3 * 0.77, 2.46, offset4, 2.006, "#918778");
    callback2(offset5, input4 + offset4, -offset3 * 0.77, 2.59, 0.083, 2.143, "#514e4b");
    front(
      offset5 - 0.7,
      offset5 + 0.16,
      input4 + 0.016,
      input4 + offset4 - 0.007,
      -offset3 * 0.77 + 1.017,
      "#696662",
    );
    top(
      offset5 - 1.65,
      offset5 + 1.1,
      -offset3 * 0.77 - 0.85,
      -offset3 * 0.77 + 1.54,
      input4 + 0.01,
      "#959291",
    );
  }
  if (callback() > 0.36) {
    callback2(input2 - input3 * 0.37, input4, -offset3 * 0.62, 0.597, 1.19, 0.518, "#895d4b");
    callback2(input2 - input3 * 0.37, input4 + 1.186, -offset3 * 0.62, 0.668, 0.09, 0.612, "#81786a");
    top(
      input2 - input3 * 0.37 - 1,
      input2 - input3 * 0.37 + 0.188,
      -offset3 * 0.62 - 0.39,
      -offset3 * 0.62 + 0.695,
      input4 + 0.015,
      "#9b9691",
    );
  }
  for (let index = 0; index < 3; index++) {
    const offset6 = input2 + (callback() - 0.5) * (input3 - 0.85);
    const offset7 = -1.5 - callback() * (offset3 - 2);
    const offset8 = 0.216 + callback() * 0.6;
    callback2(offset6, input4, offset7, 0.17, offset8, 0.17, "#a8aaa8");
    callback2(offset6, input4 + offset8, offset7, 0.27, 0.128, 0.27, "#dcdcd9");
  }
}
function fireEscape(input: CityBuilder, input2: number, input3: number, input4: number): void {
  const { front, side, box, quad } = input;
  const offset = input4 * input2 * 0.154;
  const offset2 = offset - 1.784;
  const offset3 = offset + 1.784;
  const text = "#4d4944";
  const text2 = "#67625a";
  function callback(
    input5: number,
    input6: number,
    input7: number,
    input8: number,
    input9: number,
    input10: number,
    input11: string,
  ): void {
    const distance = Math.hypot(input8 - input5, input9);
    const offset4 = (input10 * input9) / distance;
    const offset5 = (input10 * (input8 - input5)) / distance;
    quad(
      [input5 - offset4, input6 - offset5, input7],
      [input8 - offset4, input6 - input9 - offset5, input7],
      [input8 + offset4, input6 - input9 + offset5, input7],
      [input5 + offset4, input6 + offset5, input7],
      input11,
    );
  }
  for (let index = 0; index < 4; index++) {
    const offset4 = input3 - 3.66 - index * 3.425;
    box(offset, offset4 - 0.102, 0.593, 3.61, 0.091, 1.189, text);
    box(offset, offset4 + 0.927, 1.181, 3.644, 0.053, 0.038, text2);
    box(offset, offset4 + 0.183, 1.181, 3.644, 0.029, 0.038, text);
    for (let index2 = 0; index2 <= 27; index2++) {
      const offset7 = offset2 + ((offset3 - offset2) * index2) / 27;
      front(offset7 - 0.012, offset7 + 0.012, offset4 - 0.014, offset4 + 0.948, 1.182, text);
    }
    for (let value of [offset2, offset3]) {
      box(value, offset4 - 0.021, 1.16, 0.048, 1.03, 0.05, text);
      box(value, offset4 + 0.918, 0.591, 0.042, 0.06, 1.146, text2);
      for (let index2 = 0; index2 < 8; index2++)
        side(value, index2 * 0.144, index2 * 0.144 + 0.031, offset4, offset4 + 0.971, text);
      quad(
        [value, offset4 - 1.072, 0.032],
        [value, offset4 - 0.067, 1.128],
        [value, offset4 - 0.067, 1.056],
        [value, offset4 - 0.973, 0.032],
        text,
      );
    }
    if (index === 3) continue;
    const input42 = index % 2 === 0 ? input4 : -input4;
    const offset5 = offset + input42 * 1.255;
    const offset6 = offset - input42 * 1.255;
    for (let side2 of [0.401, 0.989]) {
      callback(offset5, offset4, side2, offset6, 3.425, 0.052, text);
      callback(offset5, offset4 + 0.742, side2, offset6, 3.425, 0.023, text2);
    }
    for (let index2 = 1; index2 < 16; index2++) {
      const offset7 = offset5 + ((offset6 - offset5) * index2) / 16;
      const offset8 = offset4 - (index2 * 3.425) / 16;
      front(offset7 - 0.099, offset7 + 0.099, offset8 - 0.038, offset8, 0.941, text);
      if (index2 % 2) {
        front(offset7 - 0.019, offset7 + 0.019, offset8, offset8 + 0.734, 0.981, text);
      }
    }
  }
}
function roofTerrace(input: CityBuilder) {
  const { front: callback, box: callback2, top, side } = input;
  const value = -11;
  const amount = 11;
  const value2 = -15.4;
  for (let index = 0; index < 3; index++)
    brownstoneFacade(
      input,
      -7.33 + 7.33 * index,
      7.34,
      -0.23,
      [0, 2, 5][index],
      5,
      seededRandom(943 + index),
    );
  side(value, value2, 0, -17.6, -0.09, 0.892, "brick", [0, 0, 4.82, 6.54]);
  side(amount, value2, 0, -17.6, -0.09, 0.8, "brick", [0, 0, 4.82, 6.54]);
  top(value, amount, value2, 0.01, 0.008, "#c0bfbb", "board", [0, 0, 3, 2.4]);
  callback2(0, -0.17, -0.021, 22.21, 0.223, 0.337, "#968d80");
  for (let value3 of [value + 0.08, amount - 0.08])
    callback2(value3, -0.177, -7.7, 0.187, 0.253, 15.4, "#979084");
  picketFence(input, -10.91, 10.91, -0.133);
  picketFence(input, -15.38, -0.111, value + 0.138, true);
  picketFence(input, -15.38, -0.111, amount - 0.138, true);
  for (let value3 of [-7.78, 6.71])
    for (let index = 0; index < 3; index++) {
      const offset = -2.33 - index * 1.574;
      callback2(value3, 0.009, offset, 3.44, 0.15, 1.039, "#514e49");
      callback2(value3, 0.144, offset, 3.29, 0.058, 0.968, "#869293");
      callback2(value3, 0.074, offset - 0.481, 3.45, 0.116, 0.041, "#6b706e");
      for (let index2 = -1; index2 < 2; index2++)
        top(
          value3 + index2 * 1.084 - 0.521,
          value3 + index2 * 1.084 + 0.521,
          offset - 0.447,
          offset + 0.447,
          0.211,
          "#b8c9ce",
          "flat",
          void 0,
          [0.74, 0.814, 1.09, 0.97],
        );
      top(value3 - 1.946, value3 + 1.578, offset - 0.55, offset + 0.52, 0.024, "#948d82");
    }
  callback2(1.287, 0.023, -11.04, 10.21, 2.917, 5.31, "#99928e");
  callback2(1.287, 2.984, -11.03, 10.46, 0.165, 5.59, "#474744");
  callback2(1.287, 2.93, -11.03, 10.39, 0.055, 5.49, "#636260");
  const random = seededRandom(856);
  for (let index = 0; index < 76; index++) {
    const offset = -3.786 + index * 0.1335;
    const offset2 = 0.911 + 0.161 * random();
    callback(offset, offset + 0.134, 0.051, 2.965, -8.382, "#a59e98", "flat", void 0, [
      offset2 * 0.793,
      offset2 * 0.84,
      offset2,
      1.003 * offset2,
    ]);
    callback(offset, offset + 0.014, 0.055, 2.957, -8.374, "#75716c");
    callback(offset + 0.014, offset + 0.022, 0.055, 2.957, -8.371, "#beb9b3");
  }
  for (let index = 0; index < 4; index++) {
    const value3 = [-2.52, 0.37, 2.36, 5.21][index];
    callback2(value3, 0.05, -8.352, 1.57, 2.712, 0.108, "#393e3f");
    callback(value3 - 0.711, value3 + 0.711, 0.12, 2.675, -8.282, "#21292e");
    for (let index2 of [0, 1]) {
      const offset = value3 + (index2 - 0.5) * 0.692;
      const value4 = towerWindowColumns[[1, 0, 2, 4][index]][index2];
      const offset2 = offset - 0.32;
      const offset3 = offset + 0.32;
      callback(
        offset2,
        offset3,
        0.155,
        2.19,
        -8.248,
        1.17 + random() * 0.406,
        "house",
        [(value4 - 22) / 2172, 0.727, (value4 + 22) / 2172, 0.839],
        [0.49, 0.734, 1.34, 1.473],
      );
      callback(
        offset2,
        offset3,
        2.242,
        2.641,
        -8.252,
        "#a8b7bc",
        "flat",
        void 0,
        [0.821, 0.715, 1.05, 1.022],
      );
      const value5 = [
        [0.47, 0.343],
        [1.062, 1.066],
        [0.23, 1.286],
        [0, 0],
      ][index][index2];
      if (value5) {
        callback(
          offset2 + 0.021,
          offset3 - 0.022,
          2.185 - value5,
          2.185,
          -8.229,
          "#abb1b0",
          "flat",
          void 0,
          [0.746, 0.934, 0.934, 0.812],
        );
        callback(offset2 + 0.012, offset3 - 0.019, 2.177 - value5, 2.202 - value5, -8.216, "#e0e0de");
      }
      callback(offset2 + 0.012, offset2 + 0.026, 0.189, 2.186, -8.213, "#8d9ca3");
    }
    callback2(value3, 0.154, -8.22, 0.049, 2.511, 0.065, "#202a32");
    callback2(value3 - 0.112, 0.886, -8.192, 0.024, 0.294, 0.058, "#cfd2cc");
    callback2(value3 + 0.112, 0.886, -8.192, 0.024, 0.294, 0.058, "#cfd2cc");
    callback2(value3, 0.061, -8.277, 1.51, 0.076, 0.239, "#595654");
    callback2(value3, 0.021, -8.069, 1.73, 0.035, 0.357, "#817e75");
  }
  top(-3.821, 6.41, -8.382, -8.203, 0.026, "#938879");
  for (let value3 of [-3.608, 6.201]) {
    callback2(value3, 0.023, -8.313, 0.095, 2.942, 0.126, "#686660");
    callback2(value3, 0.042, -8.19, 0.124, 0.218, 0.24, "#7e7a73");
  }
  for (let index = 0; index < 24; index++) {
    const offset = -10.95 + index * 0.943;
    top(offset + 0.011, offset + 0.035, -0.921, -0.162, 0.018, "#9c9386");
  }
  hvacUnit(input, 8.94, -12.53, 1.18);
  hvacUnit(input, 8.94, -10.95);
  callback2(4.5, 0.011, -3.33, 0.62, 0.73, 0.71, "#cfcbc4");
  callback2(4.5, 0.733, -3.33, 0.678, 0.078, 0.767, "#e2e3e3");
  return input.finish();
}
function limestoneBlock(input: CityBuilder, callback: () => number) {
  const { front, top, side, box } = input;
  const amount = 31.1;
  front(-amount / 2, amount / 2, -23, 0.006, -0.22, "#31383b");
  for (let value of [-amount / 2, amount / 2]) side(value, -15, 0, -23, 0.02, "#c0bdb5");
  top(-amount / 2, amount / 2, -15, 0, 0.01, "#e8e1de");
  box(0, 0.008, -0.153, amount + 0.017, 0.194, 0.424, "#5c5d5a");
  for (let index = 0; index < 14; index++) {
    const offset = (index / 14 - 0.5) * amount;
    const offset2 = amount / 14;
    box(offset + 0.235, -23, 1e-4, 0.462, 23, 0.376, index % 3 === 0 ? "#e4dac8" : "#e9decc");
    for (let index2 = 0; index2 < 8; index2++) {
      const offset3 = -index2 * 3.043;
      box(offset + offset2 * 0.5, offset3 - 0.578, 0.027, offset2, 0.577, 0.362, "#f2e8d7");
      const offset4 = offset + 0.484;
      const offset5 = offset + offset2 - 0.04;
      const value = callback();
      const value2 =
        value > 0.78 ? "#899396" : value > 0.62 ? "#5b6366" : value > 0.32 ? "#31383e" : "#4c5052";
      const value3 = towerWindowColumns[(index + index2) % 6][index % 3];
      front(
        offset4,
        offset5,
        offset3 - 2.95,
        offset3 - 0.718,
        -0.17,
        0.62 + callback() * 0.62,
        "house",
        [(value3 - 28) / 2172, 0.666, (value3 + 27) / 2172, 0.839],
        [0.79, 1, 1.05, 1.11],
      );
      front(offset4, offset5, offset3 - 1.176, offset3 - 1.099, -0.11, "#2f2f2d");
      if (callback() > 0.77) {
        front(
          offset4 + 0.016,
          offset5 - 0.014,
          offset3 - 1.802 + callback() * 0.6,
          offset3 - 1.17,
          -0.148,
          callback() > 0.55 ? "#b7b5aa" : "#8e8779",
        );
      }
      front(offset4 + 0.831, offset4 + 0.889, offset3 - 2.943, offset3 - 0.698, -0.08, "#2e2d29");
    }
  }
  box(amount / 2, -23, 0.001, 0.265, 23, 0.376, "#e8dfce");
  box(-8, 0.01, -3, 11.27, 0.593, 5, "#777876");
  box(-8, 0.635, -3, 11.47, 0.106, 5.117, "#434544");
  return input.finish();
}
function masonryTower(input: CityBuilder, input2: boolean) {
  const { front, side, top, box: callback, quad } = input;
  const value = input2 ? 9.74 : 10.14;
  const amount = 26.8;
  const value2 = input2 ? 11.71 : 16.43;
  const random = seededRandom(input2 ? 491 : 748);
  const color = input2 ? new Color(1.46, 1.74, 2.09) : new Color(0.86, 0.72, 0.69);
  const value3 = input2 ? 6 : 5;
  front(-value / 2, value / 2, -amount, -0.044, 0.01, color, "brick", [0, 0, value / 4, amount / 2.94]);
  for (let value4 of [-1, 1])
    side(
      (value4 * value) / 2,
      -value2,
      0,
      -amount,
      0,
      color,
      "brick",
      [0, 0, value2 / 4, amount / 2.94],
      value4 < 0 ? 0.616 : 1.163,
    );
  top(-value / 2, value / 2, -value2, 0, 0, "#675e52");
  for (let index = 0; index < 9; index++) {
    const offset = -index * 2.956 - 0.68;
    for (let index2 = 0; index2 < value3; index2++) {
      const offset2 = ((index2 + 0.5) * value) / value3 - value / 2;
      const value4 = index2 === 1 || (!input2 && index2 === 3) ? 1.04 : 0.71;
      const value5 = towerWindowColumns[(index2 + index) % 6][index % 3];
      const entries: [number, number, number, number] = [(value5 - 28) / 2172, 0.666, (value5 + 28) / 2172, 0.839];
      front(
        offset2 - value4 * 0.5 - 0.08,
        offset2 + value4 * 0.5 + 0.08,
        offset - 1.91,
        offset + 0.06,
        0.026,
        "#322e2f",
      );
      front(
        offset2 - value4 * 0.5,
        offset2 + value4 * 0.5,
        offset - 1.85,
        offset,
        0.049,
        random() * 0.737 + 0.41,
        "house",
        entries,
      );
      front(
        offset2 - value4 * 0.532,
        offset2 + value4 * 0.532,
        offset - 1.978,
        offset - 1.87,
        0.096,
        input2 ? "#cebb9f" : "#b49583",
      );
      if (random() > 0.87) {
        callback(offset2, offset - 1.863, 0.172, 0.526, 0.339, 0.233, "#9c9787");
      }
    }
    if ((index === 1 && input2) || index === 0) {
      callback(0, offset + 0.051, 0.034, value + 0.103, 0.132, 0.124, input2 ? "#c7b79e" : "#886353");
    }
    for (let index2 = 0; index2 < 6; index2++)
      for (let value4 of [-1, 1]) {
        const offset2 = -1.14 - (index2 * (value2 - 2.28)) / 5;
        side(
          value4 * (value * 0.5 + 0.04),
          offset2 - 0.43,
          offset2 + 0.43,
          offset - 1.932,
          offset - 0.012,
          random() > 0.6 ? "#647278" : "#3f4345",
        );
      }
  }
  if (input2)
    for (let index = 0; index <= value3; index++)
      callback((index * value) / value3 - value / 2, -amount, 0.023, 0.097, amount, 0.12, "#c8ab84");
  callback(0, -0.31, -0.083, value + 0.11, 0.306, 0.346, input2 ? "#cabcab" : "#895d49");
  callback(0, -0.076, -0.09, value + 0.302, 0.263, 0.52, "#71645a");
  callback(0.25, 0.071, -value2 * 0.62, 4.81, 1.741, value2 * 0.52, input2 ? "#a99178" : "#a0816d");
  for (let index = -1; index <= 1; index++)
    front(
      0.25 + index * 1.059 - 0.379,
      0.25 + index * 1.059 + 0.379,
      0.352,
      1.465,
      -value2 * 0.36 + 0.008,
      "#534b44",
    );
  callback(0.25, 1.759, -value2 * 0.62, 4.96, 0.118, value2 * 0.54, "#4a4541");
  if (input2)
    for (let index = 0; index < 4; index++) {
      const offset = PI * 0.5 * index;
      const offset2 = offset + PI * 0.5;
      quad(
        [0.25 + 3.63 * Math.cos(offset), 1.872, -value2 * 0.62 + 3.63 * Math.sin(offset)],
        [0.25 + 3.63 * Math.cos(offset2), 1.872, -value2 * 0.62 + 3.63 * Math.sin(offset2)],
        [0.25 + 0.3 * Math.cos(offset2), 3.203, -value2 * 0.62 + 0.3 * Math.sin(offset2)],
        [0.25 + 0.3 * Math.cos(offset), 3.203, -value2 * 0.62 + 0.3 * Math.sin(offset)],
        index % 2 ? "#4e4946" : "#69615a",
      );
    }
  else {
    callback(3.3, 0, -5, 0.941, 2.51, 0.861, "#774134");
    callback(3.3, 2.523, -5, 1.032, 0.11, 0.968, "#625a57");
    callback(-3.8, 0, -4.84, 0.37, 3.12, 0.69, "#54403a");
    callback(-3.8, 3.114, -4.84, 0.58, 0.173, 0.738, "#282628");
    for (let value4 of [-1, 1]) callback(value4, 1.883, -value2 * 0.61, 0.034, 3.78, 0.034, "#45474b");
  }
  return input.finish();
}
function treeFrond(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
  input7: number,
  input8: number,
  input9: number,
  input10: any,
  input11 = 0,
): void {
  const { quad, box } = input;
  const distance = Math.hypot(input7, input8);
  const offset = input7 / distance;
  const offset2 = input8 / distance;
  const value = input9 === 0 ? 0.004 : 0.514;
  const value2 = input9 === 0 ? 0.506 : 0.999;
  const offset3 = input6 * 0.019;
  box(input2, input4 - input5 * 0.32, input3, offset3, input5 * 0.65, offset3, "#66533c");
  const amount = 8;
  function callback(input12: number, input13: number): [number, number, number] {
    const offset4 = input6 * (input12 - 0.5) + input11 * input13;
    const offset5 =
      (0.5 - (input12 - 0.5) ** 2 * 1.87) * input6 * 0.325 * Math.sin(input13 * 2.56) +
      input6 * 0.089 * Math.sin(input13 * PI * 2);
    return [
      input2 + offset2 * offset4 + offset * offset5,
      input4 + input5 * input13,
      input3 - offset * offset4 + offset2 * offset5,
    ];
  }
  for (let index = 0; index < amount; index++)
    for (let index2 = 0; index2 < 5; index2++) {
      const offset4 = index / amount;
      const offset5 = (index + 1) / amount;
      const offset6 = index2 / 5;
      const offset7 = (index2 + 1) / 5;
      quad(
        callback(offset4, offset6),
        callback(offset5, offset6),
        callback(offset5, offset7),
        callback(offset4, offset7),
        input10,
        "tree",
        [
          value + (value2 - value) * offset4,
          0.006 + 0.99 * offset6,
          value + (value2 - value) * offset5,
          0.006 + 0.99 * offset7,
        ],
        [0.55 + 0.564 * offset6, 0.55 + 0.564 * offset6, 0.55 + 0.564 * offset7, 0.55 + 0.564 * offset7],
      );
    }
}
function plantTrees(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
  input7: number,
  callback: () => number,
): void {
  for (let index = 0; index < input7; index++) {
    const offset = input2 + (callback() - 0.5) * input5;
    const offset2 = input3 + (callback() - 0.5) * input6;
    const offset3 = 5.42 + callback() * 6.7;
    const offset4 = input4 + (callback() - 0.5) * 4.14;
    const offset5 = offset3 * (0.827 + callback() * 0.31);
    const offset6 = Math.atan2(3.7 - offset, 6.2 - offset2) + (callback() - 0.5) * 0.43;
    const color = new Color(0.765 + callback() * 0.336, 0.728 + callback() * 0.31, 0.79 + callback() * 0.48);
    const value = callback() > 0.57 ? 1 : 0;
    treeFrond(
      input,
      offset,
      offset2,
      offset4 - offset5,
      offset5,
      offset3,
      Math.sin(offset6),
      Math.cos(offset6),
      value,
      color,
      (callback() - 0.5) * 2.57,
    );
    if (index % 3 !== 0) {
      treeFrond(
        input,
        offset + 0.751,
        offset2 - 0.372,
        offset4 - offset5 - 0.67,
        offset5 * 0.94,
        offset3 * 0.899,
        Math.sin(offset6 + 0.643),
        Math.cos(offset6 + 0.643),
        1 - value,
        color,
        0.516,
      );
    }
  }
  input.finish();
}
function gardenWall(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: number,
  callback: () => number,
): void {
  const { front, top, box } = input;
  let input22 = input2;
  for (; input22 < input3; ) {
    const offset = 6.7 + callback() * 10.7;
    const offset2 = -1.94 + callback() * 3.183;
    const offset3 = input4 - 5 * callback();
    const color = callback() > 0.5 ? new Color(1.12, 1.1, 1.11) : new Color(0.829, 0.733, 0.752);
    front(
      input22,
      input22 + offset,
      -13,
      offset2,
      offset3,
      color,
      "brick",
      [0, 0, offset / 5, 4.5],
      [0.53, 0.62, 0.792, 0.95],
    );
    top(input22, input22 + offset, offset3 - 8, offset3, offset2, "#beb8af");
    box(input22 + offset / 2, offset2 - 0.147, offset3 - 0.024, offset + 0.085, 0.259, 0.357, "#d8cfbd");
    const value = Math.floor(offset / 2.258);
    for (let index = 0; index < value; index++) {
      const offset4 = input22 + (offset * (index + 0.5)) / value;
      for (let index2 = 0; index2 < 3; index2++) {
        const offset5 = offset2 - 0.47 - index2 * 2.871;
        front(
          offset4 - 0.53,
          offset4 + 0.53,
          offset5 - 1.709,
          offset5,
          offset3 + 0.085,
          callback() > 0.49 ? "#454447" : "#637178",
        );
        front(offset4 - 0.59, offset4 + 0.59, offset5 - 1.799, offset5 - 1.667, offset3 + 0.104, "#d1c4af");
        if (callback() < 0.24) {
          front(
            offset4 - 0.433,
            offset4 + 0.506,
            offset5 - 0.827,
            offset5 - 0.072,
            offset3 + 0.105,
            "#b0afa0",
          );
        }
      }
    }
    if (callback() < 0.73) {
      const offset4 = input22 + offset * 0.5 + (callback() - 0.5) * (offset - 3);
      const offset5 = 0.54 + callback() * 0.835;
      box(offset4, offset2, offset3 - 3.479, 1.833, offset5, 1.966, "#887764");
      box(offset4, offset2 + offset5, offset3 - 3.479, 2.04, 0.114, 2.176, "#7c7168");
      box(
        input22 + offset * 0.114,
        offset2,
        offset3 - 2.731,
        0.386,
        0.56 + callback() * 0.864,
        0.437,
        "#8b6652",
      );
    }
    input22 += offset + 0.169 + callback() * 2.26;
  }
  input.finish();
}
function parkedCar(
  input: CityBuilder,
  input2: number,
  input3: number,
  input4: string,
  input5: number,
  input6 = 1,
  input7 = false,
): void {
  const { quad, box, top } = input;
  const text = "#44515a";
  const text2 = "#26292b";
  const value = -10.166;
  const callback = (input8: number, input9: number, input10: number): [number, number, number] => [
    input2 + input5 * input8 * input6,
    value + input9 * input5,
    input3 + input5 * input10 * input6,
  ];
  const callback2 = (
    input8: [number, number, number],
    input9: [number, number, number],
    input10: [number, number, number],
    input11: [number, number, number],
    input12: string,
  ) => quad(callback(...input8), callback(...input9), callback(...input10), callback(...input11), input12);
  const callback3 = (
    input8: number,
    input9: number,
    input10: number,
    input11: number,
    input12: number,
    input13: number,
    input14: string,
  ) =>
    box(
      input2 + input8 * input5 * input6,
      value + input5 * input9,
      input3 + input10 * input5 * input6,
      input11 * input5,
      input12 * input5,
      input13 * input5,
      input14,
    );
  top(
    input2 - 2.356 * input5,
    input2 + 2.3 * input5,
    input3 - 0.95 * input5,
    input3 + 1.01 * input5,
    value + 0.012,
    "#403e3d",
  );
  callback3(0, 0.207, 0, 4.136, 0.452, 1.68, input4);
  callback3(0.04, 0.142, 0, 4.03, 0.12, 1.71, text2);
  const value2 = input7 ? 1.567 : 1.414;
  const value3 = input7 ? -1.797 : -1.216;
  for (let value4 of [-1, 1]) {
    const offset = 0.836 * value4;
    const offset2 = 0.704 * value4;
    callback2(
      [-2.069, 0.645, offset],
      [-1.771, 0.884, offset],
      [1.913, 0.754, offset],
      [2.07, 0.645, offset],
      input4,
    );
    callback2(
      [-1.772, 0.841, offset],
      [1.27, 0.744, offset],
      [0.488, value2, offset2],
      [value3, value2, offset2],
      text2,
    );
    callback2(
      [-0.249, 0.862, offset * 1.012],
      [1.127, 0.813, offset * 1.012],
      [0.421, value2 - 0.086, offset2 * 1.011],
      [-0.249, value2 - 0.084, offset2 * 1.011],
      text,
    );
    callback2(
      [-0.344, 0.87, offset * 1.012],
      [-1.677, 0.91, offset * 1.012],
      [value3 + 0.13, value2 - 0.087, offset2 * 1.011],
      [-0.347, value2 - 0.087, offset2 * 1.011],
      text,
    );
    callback3(0.74, 0.838, 0.873 * value4, 0.19, 0.109, 0.131, input4);
    callback3(1.997, 0.55, 0.593 * value4, 0.173, 0.14, 0.379, "#efeee2");
    callback3(-2.057, 0.592, 0.638 * value4, 0.096, 0.177, 0.316, "#aa4b36");
    for (let value5 of [-1.308, 1.385])
      for (let index = 0; index < 10; index += 2) {
        const offset3 = (index * PI) / 5;
        const offset4 = offset3 + PI / 5;
        const offset5 = offset4 + PI / 5;
        callback2(
          [value5, 0.304, value4 * 0.852],
          [value5 + 0.313 * Math.sin(offset3), 0.304 + 0.313 * Math.cos(offset3), value4 * 0.858],
          [value5 + 0.313 * Math.sin(offset4), 0.304 + 0.313 * Math.cos(offset4), value4 * 0.858],
          [value5 + 0.313 * Math.sin(offset5), 0.304 + 0.313 * Math.cos(offset5), value4 * 0.858],
          text2,
        );
        callback2(
          [value5, 0.304, value4 * 0.865],
          [value5 + 0.16 * Math.sin(offset3), 0.304 + 0.16 * Math.cos(offset3), value4 * 0.865],
          [value5 + 0.16 * Math.sin(offset4), 0.304 + 0.16 * Math.cos(offset4), value4 * 0.865],
          [value5 + 0.16 * Math.sin(offset5), 0.304 + 0.16 * Math.cos(offset5), value4 * 0.865],
          "#a6a5a2",
        );
      }
  }
  callback2(
    [1.247, 0.765, 0.832],
    [1.247, 0.765, -0.832],
    [0.488, value2, -0.704],
    [0.488, value2, 0.704],
    "#67757c",
  );
  callback2(
    [-1.772, 0.887, 0.834],
    [-1.772, 0.887, -0.834],
    [value3, value2, -0.704],
    [value3, value2, 0.704],
    "#616d76",
  );
  callback2(
    [-1.766, 0.891, 0.831],
    [-1.766, 0.891, -0.831],
    [-2.068, 0.654, -0.832],
    [-2.068, 0.654, 0.832],
    input4,
  );
  callback2(
    [1.241, 0.768, 0.834],
    [1.241, 0.768, -0.834],
    [2.068, 0.656, -0.832],
    [2.068, 0.656, 0.832],
    input4,
  );
  callback3((0.524 + value3) / 2, value2 - 0.021, 0, 0.512 - value3, 0.067, 1.451, input4);
  if (input7) {
    callback3(-0.2, value2 + 0.051, 0, 1.153, 0.017, 1.057, "#4f5354");
  }
  callback3(2.074, 0.402, 0, 0.018, 0.183, 0.806, "#343839");
}
function courtyardStreet(input: CityBuilder): void {
  const { top: callback, box } = input;
  callback(-131, 131, -121, 149, -18.7, "#817e76", "slab", [0, 0, 47, 63]);
  callback(-87, 87, 40.16, 100, -10.31, "#b5ab9f", "slab", [0, 0, 34, 12]);
  box(0, -18.69, 40.146, 169, 8.387, 0.184, "#8a7664");
  callback(-90, 86, 65.661, 76.45, -10.169, "#6e6f71");
  callback(-85, 89, 76.45, 81.71, -10.054, "#c0bcb8", "slab", [0, 0, 33, 1.8]);
  callback(-84, 82, 61.31, 65.661, -10.054, "#aaa5a1", "slab", [0, 0, 36, 1.6]);
  for (let index = 0; index < 34; index++)
    callback(index * 4.8 - 82, index * 4.8 - 79.6, 71.086, 71.193, -10.149, "#cec4a6");
  for (let side of [65.67, 76.45]) box(0, -10.16, side, 169, 0.14, 0.129, "#aaa9a5");
  const entries = [
    "#8c8a82",
    "#ede8df",
    "#313643",
    "#4a5262",
    "#d1c9ba",
    "#485961",
    "#9f6950",
    "#dacfc4",
    "#45434b",
    "#efece9",
    "#777c7e",
    "#504d52",
  ];
  const callback2 = seededRandom(761);
  for (let index = 0; index < 2; index++)
    for (let index2 = 0; index2 < 11; index2++) {
      const value = callback2();
      if (!(value < 0.213 || (index2 === 4 && index === 1))) {
        parkedCar(
          input,
          (index2 - 5) * 5.843 + 3.08 + index * 2.14 + callback2() * 0.82,
          index ? 66.99 + callback2() * 0.23 : 75.16 - callback2() * 0.25,
          entries[(index2 * 5 + 7 * index) % 12],
          0.93 + 0.14 * callback2(),
          index ? 1 : -1,
          value > 0.64,
        );
      }
    }
  callback(-13.8, 35, -20, 32.14, -18.48, "#b5b1aa", "slab", [0, 0, 23, 22]);
  for (let index = 0; index < 3; index++)
    for (let index2 = 0; index2 < 6; index2++) {
      const offset = -10.72 + index * 5.56;
      const offset2 = -14.11 + 7.83 * index2;
      if (!(offset > -1.5 && offset2 < 15)) {
        box(offset, -18.504, offset2, 4.09, 0.547, 6.4, "#908778");
        callback(
          offset - 1.859,
          offset + 1.859,
          offset2 - 2.94,
          offset2 + 2.94,
          -17.918,
          "#57623c",
          "slab",
          [0, 0, 1.5, 1.86],
        );
      }
    }
  for (let index = -1; index <= 1; index++) {
    box(4.9 + index * 4.9, -18.5, 15.847, 4.13, 0.47, 5.12, "#aa9c8f");
    callback(
      2.967 + index * 4.9,
      6.84 + index * 4.9,
      13.399,
      18.211,
      -18.012,
      "#5f733f",
      "slab",
      [0, 0, 2, 3],
    );
  }
  input.finish();
}
function buildStreetscape(parent: any, input: any) {
  const streetscapeGroup = addGroup(parent, 0, 0, 0, 0, "Streetscape");
  streetscapeGroup.userData.effect = true;
  for (let value5 of [textures.crown, textures.houses]) {
    value5.wrapS = value5.wrapT = ClampToEdgeWrapping;
    value5.needsUpdate = true;
  }
  const options = {
    flat: cityMaterial("Masonry and steel", null, input),
    slab: cityMaterial("Roof pavers", paverTexture(), input),
    board: cityMaterial("Ipe decking", paverTexture(true), input),
    tree: cityMaterial("Summer foliage", textures.crown, input, true),
    house: cityMaterial("Brownstones", textures.houses, input),
    brick: cityMaterial("Brick", brickTexture(), input),
  };
  const callback = (input2: string, input3 = 0, input4 = 0, input5 = 0, input6 = 0) =>
    createCityBuilder(streetscapeGroup, input2, input3, input4, input5, input6, options);
  const random = seededRandom(10396);
  masonryTower(callback("Red masonry tower", 19.96, 6.892, 94.73, PI - 0.055), false).scale.set(
    0.564,
    0.646,
    0.581,
  );
  masonryTower(callback("Buff masonry tower", 14.329, 6.964, 99.57, PI - 0.068), true).scale.set(
    0.502,
    0.661,
    0.622,
  );
  courtyardStreet(callback("Courtyard and street"));
  roofTerrace(callback("Roof terrace", -14.18, -1.483, 1.024, PI / 2));
  limestoneBlock(callback("Limestone apartments", -68.75, 8.82, -12.433, PI / 2), random);
  const callback2 = (
    input2: string,
    input3: number,
    input4: number,
    input5: number,
    input6: number,
    input7: number,
    input8: number,
    input9 = 0,
    input10 = true,
  ) => {
    for (let index = 0; index < input6; index++) {
      const offset = input7 * (index - (input6 - 1) * 0.5);
      const offset2 = offset * Math.cos(input5);
      const offset3 = -offset * Math.sin(input5);
      const offset4 = random() * 0.56;
      const value5 = callback(
        input2 + " " + (index + 1),
        input3 + offset2 + offset4 * Math.sin(input5),
        0,
        input4 + offset3 + offset4 * Math.cos(input5),
        input5,
      );
      const offset5 = input8 + (random() - 0.5) * (input2 === "Neighbor" ? 0.118 : 0.963);
      brownstoneFacade(
        value5,
        0,
        input7 + 0.004,
        offset5,
        (input9 + index) % 6,
        offset5 > -3 ? 5 : 4,
        random,
        input10,
      );
      if (
        (input2 === "South block" && [1, 4, 7, 10].includes(index)) ||
        (input2 === "West block" && index === 1) ||
        (input2 === "North return" && index === 4) ||
        (input2 === "Rear gardens" && index === 0)
      ) {
        fireEscape(value5, input7, offset5, index % 2 ? -1 : 1);
      }
      if (input2 === "South block") {
        const offset6 = offset5 - 10.662;
        const value6 = index % 2 === 0 ? 1 : -1;
        value5.box(1.788 * value6, offset6, 0.25, 1.521, 0.21, 0.58, "#b6ad9e");
        value5.front(
          1.788 * value6 - 0.59,
          1.788 * value6 + 0.59,
          offset6 + 0.202,
          offset6 + 2.54,
          0.129,
          index % 3 ? "#3b3933" : "#694539",
        );
        value5.box(0.93 * value6, offset6, 0.252, 0.032, 0.962, 0.061, "#45433f");
        value5.block.scale.y = 0.821;
      }
      value5.finish();
    }
  };
  callback2("South block", 5.11, 81.706, PI, 13, 6.52, -1.726, 0);
  callback2("West block", -37.86, 32.21, PI / 2, 7, 6.6, -3.97, 3);
  callback2("North return", -22.58, -25.28, 0.003, 7, 6.36, -2.54, 4, false);
  callback2("East return", 28.51, 32.303, -PI / 2, 4, 7.03, -3.91, 0, false);
  callback2("Corner", -19.66, 22.31, PI * 0.5, 4, 6.054, -6.37, 3, false);
  callback2("Neighbor", -5.19, 25.14, PI, 2, 6.67, -4.404, 3);
  callback2("Rear gardens", 16.31, 26.87, PI, 2, 6.47, -5.67, 5);
  const value = callback("Mechanical units", -4.65, -4.336, 25.44, PI);
  hvacUnit(value, -1.66, -1.08, 0.915);
  hvacUnit(value, -2.77, -1.06, 0.789);
  hvacUnit(value, 2.38, -5.138, 0.981);
  hvacUnit(value, 3.92, -5.143, 0.981);
  balconyRails(value, [-1.69, -2.79, 2.35, 3.96]);
  value.finish();
  plantTrees(callback("West canopy"), -29.08, 32, -1.81, 14, 23, 18, random);
  plantTrees(callback("Street trees"), -18.3, 76.91, -4.394, 40, 2.17, 9, random);
  plantTrees(callback("Garden trees"), 5.48, 32.22, -6.352, 1.31, 4.79, 3, random);
  plantTrees(callback("South gardens"), -9.88, 17.95, -3.13, 5.1, 2.6, 3, random);
  plantTrees(callback("East canopy"), 18.1, 19.24, -3.37, 8.51, 3.58, 6, random);
  plantTrees(callback("Plane trees"), -7.14, 6.71, -7.97, 3.6, 39.7, 10, random);
  plantTrees(callback("Courtyard elms"), 4.94, 16.01, -10.32, 12, 1.327, 4, random);
  plantTrees(callback("Side street"), -19.65, -21.6, -3.79, 28.7, 4.937, 10, random);
  plantTrees(callback("Distant canopy"), 1.9, 91.91, 0.737, 79.61, 9.42, 32, random);
  plantTrees(callback("Terrace garden"), -39.15, 10.53, 0.143, 13.6, 9.268, 7, random);
  plantTrees(callback("Cross street"), 17.6, 65.49, -2.46, 4.93, 1.86, 2, random);
  const random2 = seededRandom(321498);
  gardenWall(callback("Garden roofs", 0, 0, 0, PI), -44.5, 19.5, -102.2, random2);
  gardenWall(callback("West roofs", 0, 0, 0, PI / 2), -58.5, 21.5, -57.9, random2);
  plantTrees(callback("Distant courtyard"), -4.69, 97.433, 1.403, 63.695, 8.551, 28, random2);
  plantTrees(callback("Linden avenue"), -46.934, 17.8, 1.354, 6.617, 45.612, 22, random2);
  plantTrees(callback("Stoops"), 20.03, 76.91, -5.81, 17.01, 2.766, 5, random2);
  callback2("East gardens", 27.11, 65.27, -PI / 2, 4, 6.35, -3.871, 4);
  callback2("West gardens", -29.83, 65.838, PI / 2, 4, 6.69, -5.643, 1);
  plantTrees(callback("Orchard"), 4.327, 48.774, -6.464, 4.036, 2.792, 4, random2);
  const value2 = callback("Garden landing", -0.673, 0, 42.06, PI);
  brownstoneFacade(value2, 0, 6.816, -2.151, 4, 4, seededRandom(383));
  fireEscape(value2, 6.816, -2.151, -1);
  value2.finish();
  const value3 = callback("Garden return", 12.37, 0, 42.89, PI - 0.021);
  brownstoneFacade(value3, 0, 6.615, -4.392, 0, 4, seededRandom(976));
  value3.finish();
  const value4 = callback("Courtyard maple");
  treeFrond(
    value4,
    10.231,
    23.45,
    -11.95,
    13.872,
    10.06,
    -0.263,
    -1,
    0,
    new Color(0.817, 0.837, 0.859),
    0.13,
  );
  treeFrond(
    value4,
    8.117,
    24.76,
    -11.59,
    12.664,
    9.54,
    -0.132,
    -1,
    1,
    new Color(0.814, 0.859, 0.782),
    -0.411,
  );
  value4.finish();
  mergeStatics(streetscapeGroup);
  freezeStaticTree(streetscapeGroup, true);
  return streetscapeGroup;
}
function createExterior(parent: any) {
  const exteriorGroup = addGroup(parent, 0, 0, 0, 0, "Exterior");
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      ...windowUniforms,
      outsideBoost,
      city: { value: textures.skyline },
      tint: { value: new Color(1, 1, 1) },
    },
    vertexShader: `varying vec3 p;varying vec3 distantPoint;
   void main(){p=position;distantPoint=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:
      outsideVisibilityGlsl +
      `varying vec3 p;varying vec3 distantPoint;
   uniform sampler2D city;
   uniform vec3 tint;uniform float outsideBoost;
   void main(){
    if(!visibleOutside(cameraPosition,distantPoint))discard;
    float angle=atan(-p.x, p.z);
    // Keep both principal outlooks on one continuous sector. At grazing
    // angles continue into the opposite edge beyond the corner columns.
    float u=.539+angle/5.764;

    float alt=p.y/length(p.xz);
    float y=.509+alt*1.117;
    vec3 col=texture2D(city,vec2(u,clamp(y,0.002,0.998))).rgb;
    if(u<.458)col=mix(texture2D(city,vec2(.282+(u-.432)*1.109,clamp(y,.002,.998))).rgb,col,smoothstep(.424,.458,u));
    if(u>.875)col=mix(col,texture2D(city,vec2(.018+(u-.875)*1.337,clamp(y,.002,.998))).rgb,smoothstep(.875,.912,u));
    float air=smoothstep(.473,.621,y);
    col=mix(col,vec3(.64,.79,1.),smoothstep(.86,1.34,y));
    float warm=1.-smoothstep(.72,.98,tint.g);
    float high=smoothstep(.01,.406,alt);
    vec3 ray=normalize(p-vec3(0.,1.54,0.));
    float corona=pow(max(.0,dot(ray,normalize(vec3(-1.,.326,.395)))),11.);
    vec3 dusk=mix(vec3(1.94,1.174,.674),vec3(.393,.541,.918),high);
    dusk+=vec3(1.,.611,.238)*corona;
    vec3 skyDay=mix(vec3(1.15,1.272,1.53),vec3(.521,.829,1.214),high);
    vec3 cityColor=(col*1.132+.019)*tint;
    vec3 sky=mix(mix(cityColor,skyDay,.54),dusk*(.77+.276*col),warm);
    gl_FragColor=vec4(mix(cityColor,sky,air)*outsideBoost,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  });
  textures.skyline.wrapS = MirroredRepeatWrapping;
  textures.skyline.wrapT = ClampToEdgeWrapping;
  textures.skyline.anisotropy = 1;
  textures.skyline.generateMipmaps = false;
  textures.skyline.minFilter = LinearFilter;
  textures.skyline.needsUpdate = true;
  const mesh = addMesh(
    exteriorGroup,
    new CylinderGeometry(127, 127, 332, 192, 1, true),
    material,
    3.4,
    1.54,
    5.65,
    false,
  );
  mesh.renderOrder = 100;
  mesh.userData.effect = true;
  mesh.name = "Horizon";
  exteriorGroup.userData.tint = material.uniforms.tint;
  freezeStaticTree(exteriorGroup, true);
  return exteriorGroup;
}

export { buildStreetscape, createExterior };
