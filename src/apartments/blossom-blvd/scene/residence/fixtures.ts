import { PI } from "../math.ts";
import {
  cachedMaterial,
  matteMaterial,
  polishedMetal,
  brassMaterial,
  nickelMaterial,
  bronzeMaterial,
  fabricMaterial,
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
  mergeStatics,
} from "../geometry/primitives.ts";
import { contactShadow } from "../materials/contact-shadows.ts";
import { sprigBouquet, flintVase, globeBulb } from "./decor.ts";
import { veinedStone, tileMaterial, quartzWorktop, brushedAppliance } from "../materials/finishes.ts";
import { sink, rangeDisplay, hobKettle } from "./building.ts";

const porcelainWhite = "#fbfaf6";
const nearBlack = "#252521";
const gunmetal = matteMaterial("#222932", 0.138, 0.39);
const graphite = matteMaterial("#5b5d5c", 0.25, 0.68);
const brushedSteel = brushedAppliance();
const opalWhite = matteMaterial("#fffcf5", 0.205);
function drawerPull(
  parent: any,
  x: number,
  y: number,
  z: number,
  input = 0.21,
  input2 = false,
  material = nickelMaterial(),
): void {
  const group = addGroup(parent, x, y, z);
  group.rotation.z = input2 ? PI / 2 : 0;
  addRod(group, material, [-input / 2, 0, 0.034], [input / 2, 0, 0.034], 0.006);
  for (let value of [-1, 1])
    addRod(group, material, [value * input * 0.323, 0, 0], [value * input * 0.323, 0, 0.034], 0.005);
}
function mixerSpout(
  parent: any,
  _input: number,
  _input2: number,
  _input3: number,
  input4 = 0.309,
  material = nickelMaterial(),
): void {
  const input42 = input4;
  const z = input42 * 0.65;
  const points: Array<[number, number, number]> = [
    [0, 0.003, 0],
    [0, input42 - 0.066, 0],
    [0, input42 - 0.024, 0.006],
    [0, input42, 0.046],
    [0, input42, z - 0.055],
    [0, input42 - 0.007, z - 0.009],
    [0, input42 - 0.037, z],
    [0, input42 - 0.075, z],
  ];
  addTube(parent, material, points, 0.014, false, 28, 10);
  addCylinder(parent, material, 0, 0.037, 0, 0.023, 0.079);
  addCylinder(parent, material, 0, 0.007, 0, 0.032, 0.014);
  addCylinder(parent, material, 0, input42 - 0.091, z, 0.022, 0.067, 0.025);
  addCylinder(parent, nearBlack, 0, input42 - 0.124, z, 0.018, 0.002);
  addRod(parent, material, [-0.038, 0.054, 0], [0, 0.054, 0], 0.019);
  addRod(parent, material, [-0.037, 0.054, 0], [-0.037, 0.145, 0.014], 0.005);
}
function wallSpout(parent: any, x: number, y: number, z: number, input?: number, input2?: any): void {
  const group = addGroup(parent, x, y, z);
  mixerSpout(group, 0, 0, 0, input, input2);
}
function towelHook(parent: any, x: number, input: number, z: number, input2 = "#e6e1d5"): void {
  addBox(parent, matteMaterial(input2, 0.26), x, input + 0.064, z, 0.059, 0.127, 0.059, 0.009, 2);
  addCylinder(parent, brassMaterial(), x, input + 0.137, z, 0.017, 0.023);
  addRod(parent, brassMaterial(), [x - 0.03, input + 0.154, z], [x + 0.014, input + 0.154, z], 0.004);
}
function soapDish(parent: any, x: number, y: number, z: number): void {
  addBox(parent, porcelainWhite, x, y, z, 0.109, 0.064, 0.014, 0.004);
  for (let value of [-1, 1])
    for (let value2 of [-1, 1])
      addBox(
        parent,
        "#787a72",
        x + 0.025 * value + value2 * 0.006,
        y + 0.006,
        z + 0.008,
        0.003,
        0.011,
        0.002,
      );
}
function refrigerator(parent: any): void {
  const parent2 = addGroup(parent, 0.411, 0, 0);
  addBox(parent2, bronzeMaterial(), 0, 1.004, -0.313, 0.81, 1.97, 0.655, 0.018);
  addBox(parent2, brushedSteel, 0, 0.692, 0.027, 0.799, 1.244, 0.091, 0.024, 2);
  addBox(parent2, brushedSteel, 0, 1.668, 0.027, 0.799, 0.66, 0.091, 0.024, 2);
  addBox(parent2, graphite, 0, 1.326, 0.058, 0.767, 0.022, 0.012);
  for (let [component, component2] of [
    [0.945, 0.585],
    [1.61, 0.387],
  ])
    addTube(
      parent2,
      nickelMaterial(),
      [
        [-0.325, component - component2 * 0.5, 0.069],
        [-0.325, component - component2 * 0.436, 0.111],
        [-0.325, component, 0.128],
        [-0.325, component + component2 * 0.437, 0.111],
        [-0.325, component + component2 * 0.5, 0.069],
      ],
      0.012,
    );
  addBox(parent2, nickelMaterial(), 0.233, 1.916, 0.076, 0.157, 0.021, 0.002);
  for (let value of [-1, 1])
    addBox(parent2, porcelainWhite, value * 0.201, 2.325, -0.038, 0.397, 0.608, 0.062, 0.004);
}
function rangeCooker(parent: any, parent2: any): void {
  const parent3 = addGroup(parent, 1.596, 0, 0);
  const material = polishedMetal("#c9caca", 0.197);
  const material2 = matteMaterial("#3c4042", 0.441, 0.31);
  addBox(parent3, graphite, 0, 0.471, -0.28, 0.784, 0.867, 0.622, 0.006);
  addBox(parent3, brushedSteel, 0, 0.162, 0.049, 0.77, 0.2, 0.048, 0.014);
  addBox(parent3, material, 0, 0.52, 0.063, 0.77, 0.498, 0.053, 0.018);
  addBox(parent3, gunmetal, 0, 0.509, 0.096, 0.657, 0.356, 0.023, 0.025);
  addBox(parent3, matteMaterial("#394044", 0.18, 0.49), 0, 0.53, 0.11, 0.547, 0.246, 0.006, 0.022);
  addTube(
    parent3,
    material,
    [
      [-0.334, 0.733, 0.099],
      [-0.29, 0.733, 0.151],
      [0, 0.733, 0.165],
      [0.29, 0.733, 0.151],
      [0.334, 0.733, 0.099],
    ],
    0.016,
  );
  addBox(parent3, brushedSteel, 0, 0.838, 0.042, 0.789, 0.154, 0.104, 0.014);
  addBox(parent3, gunmetal, 0, 0.838, 0.099, 0.223, 0.106, 0.011, 0.009);
  for (let x of [-0.321, -0.196, 0.196, 0.321]) {
    addRod(parent3, graphite, [x, 0.837, 0.084], [x, 0.837, 0.118], 0.047);
    addRod(parent3, material, [x, 0.837, 0.117], [x, 0.837, 0.159], 0.038);
    addBox(parent3, brushedSteel, x, 0.837, 0.16, 0.018, 0.064, 0.018, 0.005);
    addBox(parent3, nearBlack, x, 0.859, 0.172, 0.003, 0.012, 0.002);
  }
  rangeDisplay(parent3, 0, 0.839, 0.106);
  addBox(parent3, material2, 0, 0.917, -0.256, 0.778, 0.029, 0.62, 0.011);
  addBox(parent3, material, 0, 0.916, 0.054, 0.799, 0.028, 0.017, 0.006, 2);
  for (let x of [-0.183, 0.183])
    for (let z of [-0.41, -0.12]) {
      addCylinder(parent3, material2, x, 0.944, z, 0.088, 0.021, 0.088, 24);
      addCylinder(parent3, bronzeMaterial(), x, 0.952, z, 0.072, 0.018);
      addDisc(parent3, material2, x, 0.957, z, 0.104, 0.008, 26);
      for (let index = 0; index < 8; index++) {
        const rotation = (index * PI) / 4;
        const group = addGroup(parent3, x, 0, z, rotation);
        addBox(group, material2, 0.091, 0.96, 0, 0.085, 0.026, 0.014, 0.003);
      }
    }
  for (let x of [-0.363, 0, 0.363]) addBox(parent3, material2, x, 0.957, -0.263, 0.02, 0.032, 0.587, 0.004);
  for (let z of [-0.547, -0.265, 0.036]) addBox(parent3, material2, 0, 0.955, z, 0.735, 0.032, 0.017, 0.004);
  hobKettle(parent3);
  for (let x of [
    -0.309, -0.293, -0.277, -0.261, -0.245, -0.229, -0.213, -0.197, -0.181, -0.165, -0.149, -0.133, -0.117,
    -0.101, -0.085, -0.069, -0.053,
  ])
    addBox(parent3, material2, x, 0.984, -0.131, 0.007, 0.017, 0.306, 0.002);
  const parent4 = addGroup(parent2, 1.595, 1.596, -0.171);
  addBox(parent4, brushedSteel, 0, 0, -0.107, 0.786, 0.446, 0.369, 0.012);
  addBox(parent4, gunmetal, 0, 0, 0.084, 0.768, 0.297, 0.021, 0.008);
  addBox(
    parent4,
    cachedMaterial("Microwave glass", { color: "#bcc1be", roughness: 0.117, metalness: 0.907 }),
    -0.063,
    0.003,
    0.097,
    0.594,
    0.277,
    0.01,
    0.003,
  );
  addBox(parent4, material2, 0.335, 0, 0.099, 0.096, 0.301, 0.006);
  for (let index = 0; index < 7; index++)
    for (let index2 = 0; index2 < 3; index2++)
      addBox(
        parent4,
        "#afb0b0",
        0.313 + index2 * 0.023,
        -0.099 + index * 0.031,
        0.106,
        index % 2 ? 0.011 : 0.006,
        0.004,
        0.002,
      );
  addTube(
    parent4,
    polishedMetal("#d2cecb", 0.184),
    [
      [0.243, -0.155, 0.091],
      [0.243, -0.12, 0.132],
      [0.243, 0, 0.161],
      [0.243, 0.12, 0.132],
      [0.243, 0.155, 0.091],
    ],
    0.012,
    false,
    42,
    18,
  );
}
function buildKitchen(shell: any) {
  const appliances = shell.section("Range and refrigerator", 4.251, 8.16, 5.072, 10.59, "x");
  shell.appliances = appliances;
  const kitchenCountersGroup = addGroup(shell.base, 0, 0, 0, 0, "Kitchen counters");
  const parent = addGroup(kitchenCountersGroup, 4.324, 0, 8.17, -PI / 2);
  const parent2 = addGroup(appliances, 4.324, 0, 8.17, -PI / 2);
  const material = quartzWorktop();
  addBox(parent2, tileMaterial("subway"), 1.531, 1.243, -0.363, 1.452, 0.712, 0.042);
  addBox(parent2, material, 1.54, 0.988, -0.329, 1.406, 0.151, 0.036);
  addBox(parent, "#796d62", 1.52, 0.372, -0.257, 1.422, 0.712, 0.422);
  for (let [x, width] of [
    [1.012, 0.35],
    [2.114, 0.225],
  ]) {
    addBox(parent, porcelainWhite, x, 0.472, -0.259, width, 0.843, 0.541, 0.005);
    addBox(parent, material, x, 0.91, -0.21, width + 0.009, 0.038, 0.52, 0.006);
    addBox(parent, "#e3dfd7", x, 0.741, 0.014, width - 0.015, 0.219, 0.027, 0.004);
    drawerPull(parent, x, 0.746, 0.036, 0.12);
    addBox(parent2, porcelainWhite, x, 1.983, -0.227, width - 0.009, 1.243, 0.333, 0.007);
  }
  for (let value of [-1, 1])
    addBox(parent2, porcelainWhite, 1.596 + 0.194 * value, 2.223, -0.227, 0.382, 0.797, 0.336, 0.005);
  refrigerator(parent2);
  addBox(parent, brushedSteel, 0.411, 0.305, -0.273, 0.791, 0.609, 0.673, 0.012);
  rangeCooker(parent, parent2);
  soapDish(parent2, 1.014, 1.156, -0.326);
  const parent3 = addGroup(kitchenCountersGroup, 3.185, 0, 11.155, PI / 2);
  addBox(parent3, "#887a69", 1.378, 0.387, -0.412, 2.756, 0.717, 0.715, 0.013);
  addBox(parent3, matteMaterial("#f6f4ee", 0.45), 1.351, 0.399, -0.436, 2.715, 0.699, 0.797, 0.012);
  for (let [component, x, width] of [
    [0, 0.32, 0.621],
    [1, 0.852, 0.429],
    [2, 1.282, 0.413],
    [3, 1.696, 0.41],
    [4, 2.108, 0.404],
    [5, 2.505, 0.379],
  ])
    if (component) {
      const value = component === 1 || component > 3;
      addBox(
        parent3,
        matteMaterial(porcelainWhite, 0.421),
        x,
        value ? 0.38 : 0.488,
        -0.012,
        width - 0.006,
        value ? 0.593 : 0.803,
        0.042,
        0.004,
      );
      const value2 = component % 2 === 0 ? 1 : -1;
      drawerPull(parent3, x + value2 * (width / 2 - 0.048), value ? 0.541 : 0.697, 0.013, 0.162, true);
      if (value) {
        addBox(parent3, porcelainWhite, x, 0.787, -0.012, width - 0.007, 0.208, 0.042, 0.006);
        drawerPull(parent3, x, 0.777, 0.012, 0.177);
      }
    } else {
      addBox(parent3, brushedSteel, x, 0.478, -0.021, width, 0.824, 0.057, 0.009);
      addBox(parent3, bronzeMaterial(), x, 0.829, 0.012, width - 0.018, 0.049, 0.02, 0.005);
      drawerPull(parent3, x, 0.748, 0.024, 0.497);
      addBox(parent3, fabricMaterial("#e4ded7"), x + 0.112, 0.541, 0.077, 0.206, 0.445, 0.023, 0.008);
      for (let side of [0.356, 0.375, 0.387])
        addBox(parent3, "#808d88", x + 0.112, side, 0.09, 0.203, 0.006, 0.002);
    }
  sink(parent3, material);
  addBox(parent3, material, 0.15, 0.998, -0.401, 0.101, 0.146, 0.862, 0.006);
  flintVase(parent3, 0.369, 0.933, -0.699);
  addEllipsoid(parent3, polishedMetal("#d8c8aa", 0.284), 0.393, 0.984, -0.792, 0.061, 0.051, 0.051, 22);
  soapDish(addGroup(parent3, 0.251, 0, -0.216, PI / 2), 0, 1.177, -0.03);
  for (let [component, component2] of [4.072, 3.811, 3.341].entries())
    sprigBouquet(kitchenCountersGroup, component2, 0.798, 11.255, component);
  contactShadow(parent3, 1.299, -0.433, 3.012, 1.193, 0.006, 0.28, 8, 0.638);
  contactShadow(parent, 1.129, -0.087, 2.339, 0.607, 0.006, 0.29, 8, 0.47);
  mergeStatics(kitchenCountersGroup);
  mergeStatics(appliances);
  return kitchenCountersGroup;
}
function washstand(parent: any, x: number, z: number, input: number, input2: any): void {
  const PI2 = input < 0 ? PI : 0;
  const parent2 = addGroup(parent, x, 0, z, PI2);
  addBox(parent2, oakMaterial("#936949"), 0, 0.479, 0.248, 0.718, 0.716, 0.5, 0.01);
  for (let side of [0, 1]) {
    addBox(parent2, oakMaterial("#b58a65"), 0, 0.325 + side * 0.327, 0.505, 0.704, 0.312, 0.038, 0.004);
    drawerPull(parent2, 0, 0.409 + side * 0.329, 0.525, 0.286, false, brassMaterial());
  }
  addBox(parent2, veinedStone(), 0, 0.855, 0.261, 0.754, 0.058, 0.563, 0.01);
  const lathe = addLathe(
    parent2,
    opalWhite,
    0,
    0.884,
    0.275,
    [
      [0, 0],
      [0.201, 0],
      [0.233, 0.019],
      [0.253, 0.104],
      [0.248, 0.116],
      [0.224, 0.115],
      [0.211, 0.083],
      [0.176, 0.043],
      [0, 0.042],
    ],
    40,
  );
  lathe.scale.z = 0.728;
  wallSpout(parent2, 0.011, 0.884, 0.079, 0.248, brassMaterial());
  towelHook(parent2, 0.27, 0.885, 0.148, "#a78e63");
  const parent3 = input2.section("Bath mirror", x - 0.38, 4.24, x + 0.38, 4.55, "z");
  input2.support(parent3, x, z + input * 0.026, PI2);
  input2.mirror(parent3, x, 1.554, z + input * 0.026, 0.648, 0.936, PI2, 0.296);
  const group = addGroup(parent3, x, 2.148, z + input * 0.09, PI2);
  addRod(group, brassMaterial(), [-0.194, 0, 0], [0.194, 0, 0], 0.013);
  for (let value of [-1, 1]) globeBulb(group, value * 0.208, 0, 0, 0.061);
  contactShadow(parent2, 0, 0.252, 1.001, 0.767, 0.005, 0.37, 5, 0.48);
}
function toilet(parent: any, x: number, z: number, input: number): void {
  const parent2 = addGroup(parent, x, 0, z, input === 1 ? 0 : PI);
  addBox(parent2, opalWhite, 0, 0.541, 0.116, 0.372, 0.494, 0.19, 0.036, 2);
  addBox(parent2, opalWhite, 0, 0.795, 0.12, 0.386, 0.033, 0.197, 0.014, 2);
  addVessel(parent2, nickelMaterial(), 0, 0.816, 0.117, 0.034, 0.008);
  addLathe(parent2, opalWhite, 0, 0, 0.388, [
    [0, 0],
    [0.135, 0],
    [0.146, 0.027],
    [0.126, 0.219],
    [0.167, 0.284],
    [0.181, 0.322],
    [0.18, 0.383],
    [0, 0.383],
  ]).scale.z = 1.48;
  addEllipsoid(parent2, opalWhite, 0, 0.398, 0.405, 0.19, 0.028, 0.274, 26);
  addEllipsoid(parent2, matteMaterial("#eeeae2", 0.403), 0, 0.427, 0.405, 0.187, 0.023, 0.274, 26);
  contactShadow(parent2, 0, 0.36, 0.558, 0.903, 0.006, 0.37, 3, 0.452);
}
function shower(parent: any, input: any, z: number, input2: number): void {
  const PI2 = input2 < 0 ? PI : 0;
  const parent2 = addGroup(parent, 7.786, 0, z, PI2);
  const depth = input2 === 1 ? 1.732 : 1.584;
  const parent3 = input.section(
    "Shower tile",
    7.35,
    Math.min(z, z + input2 * depth),
    8.23,
    Math.max(z, z + input2 * depth),
    "x",
  );
  const parent4 = addGroup(parent3, 7.786, 0, z, PI2);
  addBox(parent4, tileMaterial("subway"), input2 * 0.394, 1.458, depth / 2, 0.021, 2.479, depth);
  addBox(parent4, tileMaterial("subway"), 0, 1.458, 0.01, 0.775, 2.479, 0.021);
  addBox(parent2, opalWhite, 0, 0.107, depth / 2, 0.787, 0.203, depth, 0.017);
  for (let value of [-1, 1]) {
    addBox(parent2, opalWhite, 0.348 * value, 0.282, depth / 2, 0.09, 0.505, depth, 0.024, 2);
    addBox(
      parent2,
      opalWhite,
      0,
      0.285,
      depth / 2 + (depth / 2 - 0.049) * value,
      0.767,
      0.499,
      0.096,
      0.024,
      2,
    );
  }
  addVessel(parent2, nickelMaterial(), 0, 0.212, 0.236, 0.039, 0.004);
  const material = brassMaterial();
  addRod(parent4, material, [0, 1.838, 0.003], [0, 1.838, 0.044], 0.019);
  addRod(parent4, material, [0, 1.834, 0.044], [0, 2.106, 0.044], 0.012);
  addTube(
    parent4,
    material,
    [
      [0, 1.832, 0.045],
      [0, 2.109, 0.045],
      [0, 2.19, 0.109],
      [0, 2.19, 0.311],
      [0, 2.156, 0.365],
    ],
    0.011,
  );
  addVessel(parent4, material, 0, 2.131, 0.365, 0.106, 0.03);
  addVessel(parent4, bronzeMaterial(), 0, 2.115, 0.365, 0.098, 0.005);
  addRod(parent4, material, [0, 1.105, 0.023], [0, 1.105, 0.066], 0.073);
  addRod(parent4, material, [0, 1.105, 0.072], [0.068, 1.01, 0.072], 0.011);
  addRod(parent4, material, [0, 0.739, 0.014], [0, 0.739, 0.195], 0.029);
  const material2 = cachedMaterial("Bath screen", {
    color: "#ceebe7",
    roughness: 0.16,
    transparent: true,
    opacity: 0.143,
    depthWrite: false,
  });
  addBox(parent4, material2, -input2 * 0.33, 1.339, 0.423, 0.009, 1.61, 0.821).castShadow = false;
  for (let side of [0.02, 0.836])
    addRod(parent4, material, [-input2 * 0.33, 0.529, side], [-input2 * 0.33, 2.145, side], 0.008);
  addRod(parent4, material, [-input2 * 0.33, 2.14, 0.02], [-input2 * 0.33, 2.14, 0.836], 0.008);
  for (let index = 0; index < 2; index++)
    towelHook(parent2, input2 * (0.136 + index * 0.091), 0.535, depth - 0.05, index ? "#665c4e" : "#dbccb7");
  mergeStatics(parent3);
}
function buildBathroom(shell: any) {
  const bathroomFixturesGroup = addGroup(shell.base, 0, 0, 0, 0, "Bathroom fixtures");
  for (let value of [-1, 1]) {
    const value2 = value < 0 ? 4.23 : 4.56;
    washstand(bathroomFixturesGroup, 6.85, value2, value, shell);
    toilet(bathroomFixturesGroup, 6.026, value2, value);
    shower(bathroomFixturesGroup, shell, value < 0 ? 3.96 : 4.8, value);
    const value3 = value < 0 ? 2.99 : 5.982;
    const parent = shell.section("Linen rail", 5.49, value3 - 0.29, 5.57, value3 + 0.29, "x");
    shell.support(parent, 5.587, value3, PI / 2);
    const group = addGroup(parent, 5.587, 0, value < 0 ? 2.99 : 5.982, PI / 2);
    drawerPull(group, 0, 1.422, 0, 0.543, false, brassMaterial());
    for (let value4 of [-1, 1]) {
      const material = fabricMaterial(value4 === -1 ? "#e6e3d9" : "#cdbea6");
      addBox(group, material, value4 * 0.108, 1.118, 0.039, 0.208, 0.637, 0.049, 0.02, 2);
      addBox(group, fabricMaterial("#eee7db"), value4 * 0.108, 0.853, 0.064, 0.201, 0.025, 0.002);
    }
  }
  mergeStatics(bathroomFixturesGroup);
  return bathroomFixturesGroup;
}

export { buildKitchen, buildBathroom };
