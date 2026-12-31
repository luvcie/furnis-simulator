import { Box3, Vector3 } from "three";
import { furnitureCatalog } from "../../../../design/catalog.ts";
import { PI, tau, clamp } from "../math.ts";
import { gltfScenes, seededRandom, paintTexture, cachedTexture } from "../materials/textures.ts";
import {
  cachedMaterial,
  matteMaterial,
  polishedMetal,
  brassMaterial,
  bronzeMaterial,
  fabricMaterial,
  doubleSided,
  oakMaterial,
} from "../materials/library.ts";
import {
  addGroup,
  addBox,
  addPlane,
  addFlatPlane,
  addCylinder,
  addEllipsoid,
  addDisc,
  addRod,
  addTube,
  addLathe,
  addVessel,
  addSurface,
  addRoundedSlab,
  mergeStatics,
} from "../geometry/primitives.ts";
import { contactShadow } from "../materials/contact-shadows.ts";
import {
  smallPlant,
  blossomVase,
  vase,
  flowerBouquet,
  floorPlant,
  bookStack,
  candle,
  globeBulb,
  tableLamp,
  woodBowl,
} from "../residence/decor.ts";
import { veinedStone, pillowMaterial, rug, artFrame } from "../materials/finishes.ts";
import { upholsteryShell, knitMaterial, pillow, cushion, drapedBlanket } from "./upholstery.ts";

function paddedPanel(
  parent: any,
  material: any,
  input: number,
  input2: number,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
  input7 = 1,
): void {
  const value = doubleSided(material);
  const callback = (input8: number, input9: number): [number, number, number] => {
    const offset = (input8 - 0.5) * input4;
    const amount = 0.056;
    const offset2 = input9 * (input5 + input6 + 0.07);
    const value2 = Math.min(offset2, input5);
    const value3 = Math.min(PI / 2, Math.max(0, offset2 - input5) / amount);
    const value4 = Math.max(0, offset2 - input5 - (amount * PI) / 2);
    const offset3 =
      0.006 * Math.sin(31 * offset + input7 + 2 * input9) +
      0.005 * Math.sin(58 * offset + Math.sin(8 * input9)) +
      0.003 * Math.cos(input9 * 12 + offset * 8);
    const offset4 = 0.021 * Math.sin(offset * 9 + input7) + 0.017 * Math.cos(offset * 13 + 2 * input9);
    const offset5 = offset3 * (1 + 0.78 * Math.sin(input9 * 3));
    return [
      input + offset + 0.012 * Math.cos(input9 * 4),
      input2 +
        Math.cos(value3) * (amount + offset5) -
        amount -
        value4 * (1 + offset4 * 0.77) +
        0.013 * Math.sin(offset * 13) * input9,
      input3 + value2 + Math.sin(value3) * (amount + offset5) + offset4 * input9,
    ];
  };
  addSurface(parent, value, 28, 26, callback, input4 / 0.41, (input5 + input6) / 0.41);
  for (let index = 0; index < 24; index++) {
    const offset = index / 23;
    const start = callback(offset, 1);
    const end: [number, number, number] = [
      start[0] + 0.008 * Math.cos(offset * 32),
      start[1] - 0.044 - 0.01 * Math.sin(index),
      start[2] + 0.009,
    ];
    addRod(parent, material, start, end, 0.0028, 0.001, 4);
  }
}
function sofa(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const offset = model === "chaise";
  const offset2 = model === "velvet";
  const offset3 = model === "teak";
  const value = offset ? 2.82 : offset2 ? 2.37 : offset3 ? 2.28 : 2.48;
  const material = fabricMaterial(color || palette.main, offset2 ? "velvet" : offset ? "linen" : "boucle");
  const width = offset2 ? 0.205 : 0.134;
  const material2 = offset3 ? oakMaterial(palette.wood) : brassMaterial();
  const value2 = offset3 ? 0.212 : 0.118;
  for (let value4 of [-1, 1])
    for (let value5 of [-1, 1]) {
      const offset4 = value4 * (value / 2 - 0.144);
      const offset5 = 0.358 * value5 + (value5 > 0 && value4 < 0 && offset ? 0.7 : 0);
      addRod(
        parent,
        material2,
        [offset4 + value4 * 0.034, 0.014, offset5 + value5 * 0.031],
        [offset4, value2 + 0.02, offset5],
        0.021,
        0.033,
      );
      contactShadow(parent, offset4, offset5, 0.171, 0.171, 0.012, 0.43, 2);
    }
  addBox(
    parent,
    offset3 ? oakMaterial(palette.wood) : material,
    0,
    (value2 + 0.304) * 0.5,
    0,
    value - 0.024,
    0.304 - value2,
    0.919,
    0.037,
    2,
  );
  addBox(parent, material, 0, 0.566, -0.393, value - 0.02, 0.629, 0.17, 0.062, 3).rotation.x = -0.102;
  const value3 = offset ? 3 : 2;
  const width2 = (value - 2 * width - 0.017) / value3;
  for (let index = 0; index < value3; index++) {
    const x2 = width2 * (index - (value3 - 1) * 0.5);
    const value4 = offset && index === 0 ? 0.717 : 0;
    if (value4) {
      addBox(parent, material, x2, 0.209, 0.744, width2, 0.19, 0.766, 0.037, 2);
    }
    cushion(
      parent,
      material,
      x2,
      0.411,
      0.075 + value4 * 0.5,
      width2 - 0.007,
      0.218,
      0.852 + value4,
      2 + index,
    );
    const group = addGroup(
      parent,
      x2,
      0.753 + 0.008 * Math.sin(8 * index),
      -0.219,
      [0.04, -0.012, -0.026][index],
    );
    group.rotation.x = [-0.151, -0.18, -0.14][index];
    group.rotation.z = [-0.024, 0.009, 0.022][index];
    upholsteryShell(group, material, 0, 0, 0, width2 - 0.008, 0.559, 0.208, 0.077, {
      axis: 2,
      loft: 0.035,
      seed: 6.2 + index,
      rumple: 0.0046,
      align: 0.143,
      welt: 0.0036,
      shape: (input, input2, input3, input4) => {
        input[1] += 0.013 * Math.cos(input2 * 3 + index * 2.5) * input3 - 0.005 * (1 - input2 * input2);
        input[2] += 0.008 * Math.sin(4 * input2 + index * 4) * input3;
      },
    });
    if (offset2)
      for (let index2 = -2; index2 <= 2; index2++) {
        const box = addBox(group, material, index2 * 0.173, 0, 0.051, 0.172, 0.53, 0.155, 0.067, 2);
        box.rotation.z = 0.003 * index2;
      }
  }
  for (let value4 of [-1, 1]) {
    const x2 = value4 * (value / 2 - width / 2);
    if (offset3) {
      for (let value5 of [-0.363, 0.335])
        addRod(parent, material2, [x2, 0.21, value5], [x2, 0.64, value5 + 0.035], 0.023, 0.02);
      addBox(parent, material2, x2, 0.64, 0, 0.106, 0.048, 0.844, 0.022, 2);
    } else {
      if (offset2) {
        addBox(parent, material, x2, 0.42, 0, width, 0.5, 0.932, 0.062, 2);
        addCylinder(parent, material, x2, 0.683, -0.004, 0.134, 0.936, 0.134, 32).rotation.x = PI / 2;
        addDisc(parent, brassMaterial(), x2, 0.683, 0.461, 0.097, 0.004).rotation.x = 0;
      } else {
        upholsteryShell(
          parent,
          material,
          x2,
          0.438,
          offset && value4 < 0 ? -0.116 : 0,
          width,
          0.55,
          offset && value4 < 0 ? 0.694 : 0.94,
          0.041,
          { axis: 0, seed: value4 + 6.3, rumple: 0.0016, loft: 0.006, welt: 0.0028, align: value4 * 0.58 },
        );
      }
    }
  }
  const material3 = fabricMaterial(palette.ivory, "boucle");
  const material4 = fabricMaterial(palette.name === "Pearl" ? "#ca9797" : palette.accent, "velvet");
  const material5 = pillowMaterial(0, palette.ivory, palette.ink);
  if (offset) {
    pillow(
      parent,
      material3,
      -value / 2 + 0.27,
      0.736,
      -0.085,
      0.382,
      0.43,
      0.115,
      -0.212,
      0.376,
      0.148,
      2.7,
    );
  }
  pillow(
    parent,
    material4,
    -value / 2 + 0.432,
    0.734,
    0.079,
    0.501,
    0.513,
    0.216,
    -0.383,
    0.313,
    0.214,
    1.42,
  );
  if (offset || offset2) {
    pillow(
      parent,
      fabricMaterial(offset ? "#c5c1b3" : palette.pop),
      -value / 2 + 0.562,
      0.647,
      0.22,
      0.417,
      0.288,
      0.166,
      -0.324,
      0.264,
      -0.085,
      2.51,
    );
    pillow(
      parent,
      material5,
      value / 2 - 0.394,
      0.739,
      0.086,
      0.539,
      0.539,
      0.233,
      -0.275,
      -0.093,
      -0.204,
      4.14,
    );
    pillow(
      parent,
      pillowMaterial(1, palette.ivory, palette.ink),
      value / 2 - 0.687,
      0.693,
      0.269,
      0.45,
      0.371,
      0.167,
      -0.324,
      0.057,
      -0.118,
      5.71,
    );
  } else {
    pillow(parent, material3, value / 2 - 0.41, 0.742, 0.031, 0.485, 0.521, 0.22, -0.32, -0.28, -0.167, 8);
  }
  if (offset) {
    drapedBlanket(parent, -value / 2 + width + width2 / 2, 1.202, width2, 0.958);
  }
  if (offset2) {
    paddedPanel(parent, fabricMaterial(palette.pop), -0.097, 0.551, 0.03, 0.597, 0.456, 0.305, 4);
  }
  contactShadow(parent, 0, 0, value + 0.49, 1.47, 0.014, 0.354, 5, 0.54);
  contactShadow(parent, 0, 0, value + 0.06, 1.08, 0.015, 0.31, 5, 0.72);
  if (offset) {
    contactShadow(parent, -value / 2 + 0.543, 0.773, 1.245, 1.211, 0.014, 0.422, 4, 0.45);
  }
}
function armchair(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const material = fabricMaterial(color || palette.seat, model === "club" ? "velvet" : "boucle");
  if (model === "sling") {
    for (let value of [-1, 1]) {
      const offset = value * 0.34;
      for (let value3 of [-1, 1]) {
        addRod(
          parent,
          brassMaterial(),
          [offset, 0.012, value3 * 0.354],
          [offset, 0.599, value3 * 0.248 - 0.021],
          0.0073,
          0.009,
        );
        addRod(
          parent,
          brassMaterial(),
          [offset, 0.361, value3 * 0.253 - 0.049],
          [value * 0.25, 0.361, value3 * 0.253 - 0.049],
          0.011,
        );
        contactShadow(parent, offset, value3 * 0.333, 0.128, 0.128, 0.013, 0.37, 2);
      }
      const value2 = upholsteryShell(
        parent,
        oakMaterial(palette.wood),
        offset,
        0.609,
        -0.026,
        0.064,
        0.028,
        0.575,
        0.012,
        {
          axis: 1,
          welt: 0,
          loft: 0.002,
          rumple: 15e-5,
          shape: (input, input2, input3) => {
            input[1] += 0.012 * (input3 * input3) - 0.016 * input3;
            input[0] *= 0.76 + 0.39 * input3 * input3;
          },
        },
      );
      addRod(parent, brassMaterial(), [offset, 0.592, 0.226], [offset, 0.576, 0.227], 0.017, 0.012);
      addRod(parent, brassMaterial(), [offset, 0.38, -0.299], [value * 0.244, 0.793, -0.343], 0.012);
    }
    upholsteryShell(parent, material, 0, 0.405, 0.044, 0.619, 0.124, 0.588, 0.051, {
      axis: 1,
      seed: 4.3,
      loft: 0.022,
      rumple: 0.0036,
      welt: 0.0021,
      align: -0.38,
    }).rotation.x = -0.051;
    upholsteryShell(parent, material, 0, 0.711, -0.248, 0.574, 0.61, 0.132, 0.058, {
      axis: 2,
      loft: 0.031,
      seed: 1.81,
      rumple: 0.0043,
      welt: 0.0026,
      shape: (input, input2, input3) => {
        input[2] += 0.013 * input2 * input2;
        input[0] *= 1 + 0.037 * input3;
      },
    }).rotation.x = -0.268;
    addRod(parent, brassMaterial(), [-0.324, 0.339, -0.292], [0.324, 0.339, -0.292], 0.011);
  } else if (model === "club") {
    addVessel(parent, brassMaterial(), 0, 0.069, 0, 0.317, 0.117, 0.01);
    addVessel(parent, material, 0, 0.275, 0, 0.407, 0.34, 0.058);
    addVessel(parent, material, 0, 0.476, 0.05, 0.362, 0.124, 0.049);
    for (let index = 0; index < 14; index++) {
      const rotation = PI * 0.375 + (PI * 1.25 * index) / 13;
      const group = addGroup(parent, 0.364 * Math.sin(rotation), 0, 0.364 * Math.cos(rotation), rotation);
      const offset = 0.384 - 0.2 * Math.cos(rotation);
      addBox(group, material, 0, 0.347 + offset * 0.5, 0, 0.175, offset + 0.034, 0.147, 0.071, 2);
    }
    pillow(parent, fabricMaterial(palette.pop), 0, 0.674, -0.118, 0.378, 0.362, 0.173, -0.25, -0.21, 0.09, 1);
  } else {
    const seatCopy = gltfScenes.seat.clone(true);
    const bounds = new Box3().setFromObject(seatCopy);
    const value = bounds.getCenter(new Vector3());
    const value2 = bounds.getSize(new Vector3());
    const offset = 0.758 / value2.x;
    seatCopy.scale.setScalar(offset);
    seatCopy.position.set(-value.x * offset, -bounds.min.y * offset, -value.z * offset);
    seatCopy.traverse((node: any) => {
      if (node.isMesh) {
        node.geometry.userData.shared = true;
        node.receiveShadow = true;
        node.castShadow = true;
        if (/pillow/.test(node.material.name)) {
          node.material = color ? material : matteMaterial(palette.seat, 0.53);
        }
      }
    });
    parent.add(seatCopy);
  }
  contactShadow(parent, 0, 0, 1.132, 1.082, 0.013, 0.303, 3, 0.257);
}
function satinBrass() {
  const texture = cachedTexture("Brass satin", () =>
    paintTexture(512, 128, (context, width, height) => {
      const random = seededRandom(781);
      const imageData = context.createImageData(width, height);
      const value = Array.from({ length: width }, () => random() * 8 - 4);
      for (let index = 0; index < width; index++)
        for (let index2 = 0; index2 < height; index2++) {
          const index3 = 4 * (index + index2 * width);
          const offset = (index / width) * tau;
          const offset2 =
            233 +
            1.41 * value[index] +
            random() * 17 -
            8 +
            5 * Math.sin(offset * 6) +
            3 * Math.cos(offset * 9 + 0.37) +
            2 * Math.cos(index2 * 1.68);
          imageData.data[index3] = imageData.data[index3 + 1] = imageData.data[index3 + 2] = offset2;
          imageData.data[index3 + 3] = 255;
        }
      context.putImageData(imageData, 0, 0);
    }),
  );
  return cachedMaterial("Satin brass", {
    color: "#c79b69",
    metalness: 0.866,
    roughness: 0.434,
    map: texture,
    bumpMap: texture,
    bumpScale: 318e-6,
  });
}
function coffeeTable(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const material = veinedStone(color || "#f5f3ec");
  const material2 = oakMaterial(color || palette.wood);
  const amount = 0.407;
  if (model === "drum") {
    addVessel(parent, polishedMetal("#5d432a", 0.521), 0, 0.029, 0, 0.396, 0.049);
    addVessel(parent, satinBrass(), 0, 0.212, 0, 0.465, 0.342, 0.008, 112);
    addVessel(parent, material, 0, 0.395, 0, 0.473, 0.025, 0.005, 96);
    addDisc(parent, brassMaterial(), 0, 0.388, 0, 0.472, 0.003);
    blossomVase(parent, -0.099, amount, 0.126, palette);
    candle(parent, 0.076, amount, -0.163, 0.224);
    candle(parent, 0.206, amount, 4e-4, 0.174);
    contactShadow(parent, 0, 0, 1.495, 1.477, 0.012, 0.45, 2, 0.46);
    contactShadow(parent, 0, 0, 1.025, 1.023, 0.014, 0.36, 2, 0.71);
  } else if (model === "nest") {
    for (let value of [-1, 1]) {
      const x = 0.296 * value;
      const z = 0.122 * value;
      const radius = value < 0 ? 0.352 : 0.302;
      const y = value < 0 ? 0.412 : 0.313;
      addVessel(parent, brassMaterial(), x, 0.021, z, radius * 0.64, 0.038);
      addCylinder(parent, polishedMetal("#9b704d"), x, y / 2, z, 0.086, y - 0.025, 0.146);
      addVessel(parent, value < 0 ? material : material2, x, y, z, radius, 0.045);
      contactShadow(parent, x, z, radius * 2.06, radius * 2.06, 0.012, 0.39, 2, 0.53);
    }
    vase(parent, -0.286, 0.437, -0.144, 0.21, palette.pop, 2);
    bookStack(parent, 0.316, 0.343, 0.095, palette, 0.06, 2);
  } else {
    const value = model === "block" ? 0.036 : 0.29;
    const material22 = model === "block" ? veinedStone(color || "#d7bea1") : material2;
    addRoundedSlab(parent, material22, 0, 0.362, 0, 1.13, 0.61, 0.076, value, 0.009).rotation.x = PI / 2;
    if (model === "block") addBox(parent, material22, 0, 0.176, 0, 0.82, 0.347, 0.403, 0.037, 2);
    else
      for (let value2 of [-0.327, 0.327])
        for (let value3 of [-0.164, 0.164])
          addRod(
            parent,
            material2,
            [value2 * 1.31, 0.012, value3 * 1.28],
            [value2, 0.352, value3],
            0.021,
            0.042,
          );
    bookStack(parent, -0.216, 0.415, 0.02, palette, 0.16, 2);
    if (model === "block") {
      vase(parent, 0.256, 0.411, -0.03, 0.162, palette.ivory);
    } else {
      woodBowl(parent, 0.256, 0.413, -0.029, palette);
    }
    contactShadow(parent, 0, 0, 1.436, 0.958, 0.014, 0.324, 4, 0.27);
  }
}
function plantStand(parent: any, palette: any, color: string | null | undefined): void {
  addVessel(parent, brassMaterial(), 0, 0.039, 0, 0.143, 0.033);
  addRod(parent, brassMaterial(), [0, 0.04, 0], [0, 0.626, 0], 0.013);
  addVessel(parent, veinedStone(color || palette.ivory), 0, 0.626, 0, 0.199, 0.025);
  smallPlant(parent, 0, 0.64, 0, palette.ivory);
  contactShadow(parent, 0, 0, 0.516, 0.516, 0.015, 0.34, 2);
}
const monitorFrame = { x: 0.003, y: 1.126, z: -0.116, tilt: -0.09, w: 0.609, h: 0.34256 };
function desktopWallpaper() {
  return cachedTexture("Dawn screen", () =>
    paintTexture(
      1024,
      576,
      (context, width, height) => {
        const callback = (input: number, input2: number, items2: string[]) => {
          const gradient = context.createLinearGradient(0, input, 0, input2);
          items2.forEach((input3, index) => gradient.addColorStop(index / (items2.length - 1), input3));
          return gradient;
        };
        context.fillStyle = callback(0, 337, ["#375a92", "#899cbe", "#efb09b", "#ffd995"]);
        context.fillRect(0, 0, width, height);
        context.fillStyle = "#fff3ce";
        context.beginPath();
        context.arc(689, 217, 52, 0, Math.PI * 2);
        context.fill();
        for (let [component, component2, component3, component4, component5] of [
          [245, 36, 0.006, "#ba838b", "#f5c28d"],
          [291, 56, 0.008, "#796387", "#ac7783"],
          [359, 72, 0.0045, "#374b79", "#70628c"],
          [427, 75, 0.0064, "#163f62", "#3c4c72"],
          [495, 93, 0.005, "#113445", "#182741"],
        ] as Array<[number, number, number, string, string]>) {
          context.beginPath();
          context.moveTo(0, height);
          for (let index = 0; index <= width; index += 2) {
            const offset =
              Math.cos(component3 * index + component2) * 0.797 +
              0.32 * Math.cos(0.014 * index + component2 * 1.39) +
              0.027 * Math.cos(0.063 * index + component2 * 5) +
              0.017 * Math.sin(0.126 * index);
            context.lineTo(index, component + component2 * offset);
          }
          context.lineTo(width, height);
          context.closePath();
          context.fillStyle = callback(component - component2, component + component2, [
            component4,
            component5,
          ]);
          context.fill();
        }
        context.fillStyle = "#0e274353";
        context.fillRect(0, 0, width, 18);
        for (let [x, width2] of [
          [12, 8],
          [29, 27],
          [65, 21],
          [95, 31],
          [136, 26],
          [913, 9],
          [938, 13],
          [961, 17],
          [989, 22],
        ]) {
          context.fillStyle = "#ffffffda";
          context.fillRect(x, 7, width2, 4);
        }
        context.fillStyle = "#e9f2ff65";
        context.beginPath();
        context.roundRect(292, 516, 440, 52, 14);
        context.fill();
        const items = [
          "#36baf1",
          "#f8ede0",
          "#409aff",
          "#f9bc55",
          "#68ce91",
          "#f5f6ec",
          "#d5695b",
          "#4888bf",
          "#5d628d",
          "#e9c777",
          "#439d90",
        ];
        for (let index = 0; index < items.length; index++) {
          const offset = 301 + index * 39;
          context.fillStyle = items[index];
          context.beginPath();
          context.roundRect(offset, 525, 32, 32, 7);
          context.fill();
          context.fillStyle = index % 3 === 1 ? "#747985" : "#fffeee";
          context.beginPath();
          context.arc(offset + 16, 541, 6 + (index % 4), 0, Math.PI * 2);
          context.fill();
        }
      },
      false,
    ),
  );
}
function desktopComputer(parent: any): void {
  const material = polishedMetal("#c5caca", 0.36);
  const material2 = polishedMetal("#949d9f", 0.37);
  const parent2 = addGroup(parent, 0, 0, 0, 0, "Monitor support");
  addBox(parent2, material2, 0, 0.786, -0.122, 0.241, 0.012, 0.202, 0.006, 2);
  addBox(parent2, material, 0, 0.794, -0.122, 0.238, 0.008, 0.198, 0.004, 2);
  addBox(parent2, material, 0, 0.945, -0.201, 0.092, 0.306, 0.026, 0.012, 2);
  addRod(parent2, material2, [0, 1.104, -0.211], [0, 1.104, -0.126], 0.039, 0.038, 24);
  addTube(
    parent2,
    matteMaterial("#596369"),
    [
      [-0.086, 1.001, -0.155],
      [-0.086, 0.914, -0.188],
      [-0.064, 0.813, -0.236],
      [-0.141, 0.783, -0.253],
      [-0.161, 0.783, -0.276],
    ],
    0.0028,
  );
  const { x: x2, y, z, tilt, w: width, h: height } = monitorFrame;
  const parent3 = addGroup(parent, x2, y, z, 0, "Monitor");
  parent3.rotation.x = tilt;
  addBox(parent3, material, 0, -0.007, 0, 0.638, 0.388, 0.027, 0.012, 3);
  addBox(parent3, matteMaterial("#1d242b", 0.31, 0.31), 0, 0, 0.014, 0.631, 0.366, 0.006, 0.0028, 2);
  const map = desktopWallpaper();
  const material3 = cachedMaterial("Desktop wallpaper", {
    map,
    emissiveMap: map,
    emissive: "#ffffff",
    emissiveIntensity: 0.57,
    color: "#797e80",
    roughness: 0.52,
    metalness: 0,
  });
  const plane = addPlane(parent3, material3, 0, 0, 0.0178, width, height);
  plane.name = "Display face";
  plane.userData.separate = true;
  plane.receiveShadow = false;
  addEllipsoid(parent3, matteMaterial("#475358", 0.18), 0, 0.177, 0.0176, 0.0034, 0.0034, 0.0024, 12);
  addEllipsoid(parent3, matteMaterial("#abc7af"), 0.277, -0.192, 0.0136, 0.00125, 0.00125, 9e-4, 10);
  for (let index = -15; index <= 15; index++)
    addBox(parent3, material2, index * 0.015, -0.152, -0.01354, 0.009, 0.002, 5e-4);
  const parent4 = addGroup(parent, -0.006, 0.78, 0.134);
  addBox(parent4, material, 0, 0.006, 0, 0.342, 0.012, 0.124, 0.005, 2);
  addBox(parent4, matteMaterial("#888d90"), 0, 0.012, 0, 0.333, 0.003, 0.114, 0.0014);
  const material4 = matteMaterial("#ecebe7", 0.466);
  const material5 = matteMaterial("#d6d6d1");
  for (let index = 0; index < 6; index++) {
    const entries =
      index === 5
        ? [1, 1, 1.25, 1.45, 5.96, 1.45, 1.25, 1, 1, 1]
        : index === 0
          ? Array(16).fill(1)
          : [1 + 0.28 * (index - 1), ...Array(12).fill(1), 2.72 - 0.21 * (index - 1)];
    const offset = 0.333 / entries.reduce((result, entry) => result + entry);
    const depth = index === 0 ? 0.012 : 0.018;
    let value = -0.1665;
    for (let entry of entries) {
      addBox(
        parent4,
        index === 0 ? material5 : material4,
        value + (offset * entry) / 2,
        0.015,
        index === 0 ? -0.049 : -0.032 + (index - 1) * 0.02,
        offset * entry - 0.00155,
        0.006,
        depth,
        0.0016,
      );
      value += offset * entry;
    }
  }
  addBox(parent4, matteMaterial("#4d5a63", 0.84), 0.245, 0.002, 0.001, 0.122, 0.004, 0.158, 0.002);
  addEllipsoid(parent4, material4, 0.246, 0.009, 0.001, 0.0295, 0.023, 0.055, 24);
  addBox(parent4, material, 0.246, 0.03, -0.014, 0.003, 0.003, 0.013, 0.001);
  contactShadow(parent, 0, -0.122, 0.305, 0.26, 0.781, 0.243, 5, 0.53);
  contactShadow(parent, -0.006, 0.134, 0.408, 0.165, 0.7807, 0.291, 6, 0.62);
}
function linenBed(parent: any, palette: any, color: string | null | undefined): void {
  const material = fabricMaterial(color || "#a3a4a4", "boucle");
  const material2 = fabricMaterial("#fffeff", "linen");
  const material3 = knitMaterial("#faf8ef");
  const material4 = knitMaterial("#fcfcff", "rib");
  const group = addGroup(parent, 0, 0, 0.004);
  for (let value of [-1, 1])
    for (let value2 of [-1, 1]) {
      const offset = value * 0.774;
      const offset2 = value2 * 0.956;
      addRod(
        group,
        brassMaterial(),
        [offset + value * 0.019, 0.012, offset2 + value2 * 0.013],
        [offset, 0.174, offset2],
        0.009,
        0.022,
        16,
      );
      addRod(
        group,
        polishedMetal("#7e745a"),
        [offset, 0.131, offset2],
        [offset, 0.172, offset2],
        0.022,
        0.021,
        16,
      );
      contactShadow(group, offset, offset2, 0.169, 0.165, 0.013, 0.49, 3);
    }
  upholsteryShell(group, material, 0, 0.264, 0.017, 1.713, 0.234, 1.987, 0.036, {
    axis: 1,
    loft: 0.0017,
    rumple: 9e-4,
    welt: 0.0018,
    align: -0.83,
    seed: 3,
  });
  upholsteryShell(group, material, 0, 0.711, -0.991, 1.739, 1.124, 0.149, 0.062, {
    axis: 2,
    loft: 0.014,
    rumple: 0.0023,
    welt: 0.0029,
    align: 0.47,
    res: 17,
    seed: 4.18,
    shape: (input, input2, input3) => {
      input[0] *= 1 - 0.016 * input3;
      input[2] -= 0.015 * input3;
    },
  });
  upholsteryShell(group, material4, 0, 0.536, 0.003, 1.6, 0.281, 1.856, 0.071, {
    axis: 1,
    loft: 0.014,
    rumple: 0.00269,
    welt: 0.00165,
    align: -0.73,
    seed: 1.43,
    res: 17,
    shape: (input, input2, input3, input4) => {
      const offset = Math.max(0, input4) * (0.5 + 0.5 * Math.cos(input2 * 1.5));
      const value = Math.max(input2 * input2, input3 * input3);
      const offset2 =
        0.0047 * Math.cos(24 * input2 + input3 * 4 + Math.sin(12 * input3)) +
        0.0047 * Math.sin(23 * input3 + input2 * 5 + Math.cos(9 * input2 + 14 * input3)) +
        0.0041 * Math.cos(34 * input3 - 3 * input2 + Math.sin(8 * input3));
      const offset3 = Math.exp(-((input3 + 0.265 + 0.036 * Math.sin(4 * input2)) ** 2) / 0.009) * 0.012;
      const callback = (input5: number, input6: number) =>
        0.0062 * Math.exp(-((input5 / input6) ** 2)) - 0.0037 * Math.exp(-((input5 / (input6 * 2.6)) ** 2));
      const offset4 =
        callback(input3 - 0.74 - 0.28 * (1 - input2) + 0.026 * Math.sin(4 * input2), 0.061) *
          Math.exp(-2.2 * (1 - input2)) +
        callback(input2 + 0.49 + 0.375 * (1 - input3) + 0.061 * Math.cos(5 * input3), 0.063) *
          Math.exp(-2.9 * (1 - input3));
      input[1] +=
        offset * (offset2 + offset3) +
        Math.max(0, input4) *
          (offset4 +
            0.0034 * Math.sin(6 * input3 + 3 * input2) +
            0.005 * Math.cos(input2 * 4 + input3 * 9) * input3);
      input[0] +=
        0.0048 * value * Math.sin(24 * input3 + 4 * input4) +
        0.0048 * value * Math.cos(7 * input3 - 4 * input4);
      input[2] +=
        0.0057 * value * Math.cos(19 * input2 + 3 * input4) +
        0.004 * value * Math.sin(38 * input2 - 2 * input4);
    },
  });
  for (let value of [-1, 1]) {
    pillow(
      group,
      material3,
      value * 0.341,
      0.909,
      -0.707,
      0.712,
      0.547,
      0.242,
      -0.294,
      -value * 0.049,
      value * -0.125,
      4.4 + value * 1.9,
    );
    pillow(
      group,
      material2,
      value * 0.332,
      0.846,
      -0.493,
      0.687,
      0.435,
      0.23,
      -0.286,
      -value * 0.061,
      -value * 0.073,
      2.75 + value * 0.811,
    );
  }
  pillow(
    group,
    knitMaterial("#f4e6d3", "diamond"),
    -0.047,
    0.805,
    -0.298,
    0.839,
    0.312,
    0.196,
    -0.235,
    0.04,
    0.009,
    3.017,
  );
  contactShadow(parent, 0, 0.018, 2.398, 2.61, 0.011, 0.388, 5, 0.57);
  contactShadow(parent, 0, 0.012, 1.964, 2.28, 0.013, 0.43, 6, 0.74);
}
function bed(parent: any, palette: any, model: string, color: string | null | undefined): void {
  if (model === "linen") return linenBed(parent, palette, color);
  const offset = model === "platform";
  const offset2 = model === "scallop";
  const offset3 = model === "single";
  const width = offset3 ? 1.13 : model === "double" ? 1.53 : 1.735;
  const color2 = color || (model === "double" ? palette.seat : palette.main);
  const material = fabricMaterial(color2, offset2 ? "velvet" : "boucle");
  const material2 = oakMaterial(color || palette.wood);
  const material3 = fabricMaterial("#fcf9f3", "linen");
  const material4 = fabricMaterial(palette.ivory, "boucle");
  const y2 = offset ? -0.088 : 0;
  const parent2 = addGroup(parent, 0, y2, 0);
  for (let value3 of [-1, 1])
    for (let value4 of [-1, 1]) {
      const offset4 = value3 * (width / 2 - 0.099);
      const offset5 = value4 * 0.972;
      addRod(
        parent,
        offset ? material2 : brassMaterial(),
        [offset4, 0.008, offset5],
        [offset4, 0.189 + y2, offset5],
        offset ? 0.056 : 0.015,
        offset ? 0.056 : 0.026,
        12,
      );
      contactShadow(parent, offset4, offset5, 0.165, 0.173, 0.013, 0.42, 2);
    }
  addBox(parent2, offset ? material2 : material, 0, 0.282, 0.014, width, 0.277, 2.105, 0.053, 3);
  if (offset2)
    for (let index = 0; index < 9; index++) {
      const x2 = width * (index / 9 - 0.4444444444444444);
      const height = 1.283 - 0.19 * x2 ** 2;
      addBox(parent2, material, x2, 0.162 + height / 2, -1, width * 0.113, height, 0.124, 0.058, 4);
      addEllipsoid(parent2, material, x2, 0.159 + height, -1, width * 0.055, 0.109, 0.061, 18);
    }
  else if (offset) {
    addBox(parent2, material2, 0, 0.62, -1, width, 0.936, 0.095, 0.018);
    for (let index = 0; index < 19; index++)
      addBox(parent2, material2, width * 0.049 * (index - 9), 0.73, -0.942, 0.036, 0.695, 0.04, 0.012, 1);
    addBox(parent2, material2, 0, 1.072, -0.928, width, 0.065, 0.073, 0.008);
  } else {
    addBox(parent2, material, 0, 0.761, -0.999, width + 0.015, 1.242, 0.137, 0.063, 4);
    addTube(
      parent2,
      material,
      [
        [-width / 2 + 0.018, 0.272, -0.958],
        [-width / 2 + 0.018, 1.239, -0.958],
        [-width / 2 + 0.052, 1.343, -0.958],
        [0, 1.367, -0.958],
        [width / 2 - 0.054, 1.343, -0.958],
        [width / 2 - 0.014, 1.24, -0.958],
        [width / 2 - 0.014, 0.27, -0.958],
      ],
      0.004,
      false,
      68,
      5,
    );
  }
  addBox(parent2, material3, 0, 0.532, 0.044, width - 0.067, 0.264, 1.956, 0.081, 3);
  function callback(input: number, input2: number): [number, number, number] {
    const offset4 = input * 2 - 1;
    const offset5 = width / 2 - 0.101;
    const offset6 = Math.abs(offset4) * (offset5 + 0.323);
    const offset7 = -0.503 + input2 * 1.766;
    const value3 = Math.min(offset5, offset6);
    const value4 = Math.min(0.903, offset7);
    const clampedValue = clamp((offset6 - offset5) / 0.095, 0, PI / 2);
    const clampedValue2 = clamp((offset7 - 0.903) / 0.111, 0, PI / 2);
    const value5 = Math.max(0, offset6 - offset5 - 0.149);
    const value6 = Math.max(0, offset7 - 0.903 - 0.174);
    const offset8 = Math.cos(clampedValue) * Math.cos(clampedValue2);
    const sinAngle = Math.sin(clampedValue);
    const sinAngle2 = Math.sin(clampedValue2);
    const offset9 =
      0.005 * Math.cos(input * 41 - input2 * 6 + 0.6 * Math.cos(input2 * 18)) +
      0.005 * Math.sin(input2 * 32 + input * 8) +
      0.004 * Math.sin(input * 14 - input2 * 8);
    const offset10 =
      0.01 * Math.sin(47 * input2 + 2 * Math.sin(16 * input2) + input * 8) +
      0.006 * Math.cos(76 * input2 - 2 * input);
    const offset11 = Math.exp(-((input2 - 0.124) ** 2) / 8e-4) * 0.017;
    const offset12 =
      Math.sign(offset4) *
      (value3 + 0.099 * sinAngle + sinAngle * (0.009 + offset10 * (0.32 + value5 * 1.2)));
    const se = value4 + 0.11 * sinAngle2 + sinAngle2 * (0.008 + offset9 * 1.34);
    let ue =
      0.738 -
      0.097 * (1 - offset8) -
      Math.max(value5, value6) -
      0.024 * (1 - Math.cos(clampedValue2)) +
      offset8 * (offset9 + offset11) +
      0.004 * Math.sin(23 * input2 + 5 * input);
    if (input2 < 0.127) {
      ue += 0.013;
    }
    return [offset12, ue, se];
  }
  const value = doubleSided(fabricMaterial(palette.ivory, "boucle"));
  addSurface(parent2, value, 36, 34, (input, input2) => callback(input, 1 - input2), width / 0.54, 3.91);
  addSurface(
    parent2,
    doubleSided(material3),
    30,
    6,
    (input, input2) => {
      const value3 = callback(input, 0.148 * (1 - input2));
      value3[1] += 0.014 + 0.013 * Math.cos(input2 * PI);
      value3[0] *= 1.006;
      return value3;
    },
    width / 0.43,
    0.75,
  );
  const value2 = offset3 ? 1 : 2;
  for (let index = 0; index < value2; index++) {
    const offset4 = (index - (value2 - 1) / 2) * (width * 0.435);
    const value3 = index ? 1 : -1;
    pillow(
      parent2,
      material4,
      offset4,
      1.002,
      -0.738,
      offset3 ? 0.764 : width * 0.48,
      0.603,
      0.248,
      -0.29,
      -value3 * 0.021,
      -value3 * 0.103,
      index,
    );
    pillow(
      parent2,
      material3,
      offset4,
      0.911,
      -0.531,
      offset3 ? 0.785 : width * 0.451,
      0.461,
      0.196,
      -0.309,
      -value3 * 0.063,
      -value3 * 0.028,
      index + 2,
    );
  }
  if (offset2) {
    for (let value3 of [-1, 1])
      pillow(
        parent2,
        pillowMaterial(1, palette.ivory, palette.pop),
        value3 * 0.291,
        0.916,
        -0.326,
        0.467,
        0.437,
        0.2,
        -0.21,
        value3 * 0.08,
        value3 * 0.102,
        value3,
      );
    pillow(parent2, fabricMaterial(palette.accent), 0, 0.828, -0.23, 0.414, 0.295, 0.15, -0.15);
  } else
    pillow(
      parent2,
      fabricMaterial(palette.accent, "boucle"),
      0.015,
      0.845,
      -0.37,
      offset3 ? 0.431 : 0.747,
      0.329,
      0.216,
      -0.259,
      0.001,
      -0.037,
      0.7,
    );
  {
    const group = addGroup(parent2, 0, 0, 0.601, -PI / 2);
    paddedPanel(
      group,
      fabricMaterial(offset ? palette.seat : palette.main, "boucle"),
      0,
      0.782,
      -width / 2 + 0.012,
      0.52,
      width - 0.004,
      0.281,
      3,
    );
  }
  contactShadow(parent, 0, 0.024, width + 0.728, 2.73, 0.012, 0.32, 5, 0.53);
  contactShadow(parent, 0, 0, width + 0.2, 2.23, 0.014, 0.33, 6, 0.74);
}
function sideTable(parent: any, palette: any, model: string, color: string | null | undefined, itemId: string): void {
  const value = itemId === "sideB" && model === "glass" && palette.name === "Pearl";
  const offset = model === "glass";
  const offset2 = model !== "reed";
  const material = polishedMetal(color || "#dbb775", 0.395);
  const material2 = oakMaterial(color || palette.wood);
  if (offset) {
    for (let value2 of [-1, 1])
      for (let value3 of [-1, 1]) {
        addBox(parent, material, value2 * 0.207, 0.318, value3 * 0.187, 0.014, 0.611, 0.014, 0.002);
        addCylinder(parent, material, value2 * 0.207, 0.017, value3 * 0.187, 0.012, 0.026);
        contactShadow(parent, value2 * 0.207, value3 * 0.187, 0.077, 0.086, 0.013, 0.38, 2);
      }
    const material3 = matteMaterial("#e6e2da", 0.182, 0.29);
    for (let side of [0.123, 0.595]) {
      addBox(parent, material3, 0, side + 0.002, 0, 0.405, 0.012, 0.365, 0.003);
      for (let value2 of [-1, 1]) {
        addBox(parent, material, value2 * 0.207, side, 0, 0.013, 0.036, 0.383, 0.0017);
        addBox(parent, material, 0, side, value2 * 0.187, 0.421, 0.036, 0.014, 0.0017);
      }
    }
    if (!value) {
      const parent2 = addGroup(parent, -0.012, 0.131, 0.017, -0.086);
      addBox(parent2, matteMaterial("#bbb298"), 0, 0.023, 0, 0.317, 0.046, 0.23, 0.003);
      addBox(parent2, matteMaterial("#eae2d1"), 0.004, 0.023, 0, 0.316, 0.038, 0.229, 0.003);
      addBox(parent2, matteMaterial("#f7f5ed"), 0, 0.062, 0, 0.326, 0.035, 0.241, 0.002);
      const texture = cachedTexture("Sea fan", () =>
        paintTexture(448, 320, (context, width, height) => {
          context.fillStyle = "#faf6ed";
          context.fillRect(0, 0, width, height);
          const random = seededRandom(196);
          const callback = (x2: number, y2: number, input: number, input2: number, input3: number): void => {
            const x3 = x2 + Math.cos(input2) * input;
            const y3 = y2 + Math.sin(input2) * input;
            context.strokeStyle = ["#b12f47", "#cc6371", "#b1585d"][input3 % 3];
            context.lineWidth = input3 * 0.87 + 0.2;
            context.beginPath();
            context.moveTo(x2, y2);
            context.quadraticCurveTo((x2 + x3) * 0.5 + random() * 12, (y2 + y3) * 0.5 - 5, x3, y3);
            context.stroke();
            if (input3 > 0)
              for (let value2 of [-1, 1])
                callback(
                  x3,
                  y3,
                  input * (0.624 + random() * 0.31),
                  input2 + value2 * (0.103 + random() * 0.61),
                  input3 - 1,
                );
          };
          callback(141, 312, 59, -1.33, 7);
          callback(141, 311, 38, -1.998, 6);
          callback(142, 293, 48, -0.52, 6);
        }),
      );
      addFlatPlane(parent2, cachedMaterial("Sea fan binding", { map: texture }), 0, 0, 0.326, 0.241, 0.08);
    }
  } else {
    for (let value2 of [-1, 1])
      for (let value3 of [-1, 1])
        addRod(
          parent,
          material2,
          [value2 * 0.175, 0.01, value3 * 0.141 - 0.015],
          [value2 * 0.146, 0.267, value3 * 0.126 - 0.015],
          0.019,
          0.027,
        );
    addBox(parent, material2, 0, 0.378, -0.017, 0.438, 0.416, 0.364, 0.016);
    for (let side of [0.297, 0.487]) {
      addBox(parent, material2, 0, side, 0.166, 0.41, 0.182, 0.022, 0.008);
      addRod(parent, brassMaterial(), [0, side, 0.176], [0, side, 0.198], 0.008);
      addRod(parent, brassMaterial(), [0, side, 0.197], [0, side, 0.204], 0.015, 0.016, 24);
    }
    addBox(parent, veinedStone(), 0, 0.603, -0.015, 0.446, 0.031, 0.378, 0.008);
  }
  if (offset2) {
    const x = value ? -0.113 : 0.024;
    const z = value ? -0.04 : -0.028;
    addVessel(parent, veinedStone("#faf6ef"), x, 0.661, z, 0.054, 0.108, 0.007);
    addVessel(parent, brassMaterial(), x, 0.609, z, 0.055, 0.006);
    addCylinder(parent, brassMaterial(), x, 0.739, z, 0.013, 0.054);
    addVessel(parent, brassMaterial(), x, 0.763, z, 0.046, 0.009, 0.0018);
    globeBulb(parent, x, 0.838, z, 0.088);
    if (value) {
      const group = addGroup(parent, 0.082, 0.61, 0.013, 0.28);
      vase(group, 0, 0, 0, 0.17, "#f4f2e9", 2);
      const random = seededRandom(571);
      for (let index = 0; index < 26; index++) {
        const offset3 = random() * tau;
        const offset4 = 0.023 + random() * 0.128;
        const offset5 = 0.266 + random() * 0.151;
        const offset6 = offset4 * Math.cos(offset3);
        const offset7 = offset4 * Math.sin(offset3);
        const material3 = matteMaterial(["#e6ce9e", "#e4c18c", "#f1d8ab", "#d2b681"][index % 4]);
        addRod(group, material3, [0, 0.119, 0], [offset6, offset5, offset7], 0.00125, 48e-5, 5);
        for (let index2 = 0; index2 < 6; index2++) {
          const offset8 = 0.73 + index2 * 0.048;
          const ellipsoid = addEllipsoid(
            group,
            material3,
            offset6 * offset8,
            0.129 + (offset5 - 0.129) * offset8,
            offset7 * offset8,
            0.0052,
            0.024,
            0.0052,
            6,
          );
          ellipsoid.rotation.z = -offset6 * 4 + Math.sin(index2 * 3) * 0.31;
          ellipsoid.rotation.x = offset7 * 4;
        }
      }
    }
  } else flowerBouquet(parent, 0, 0.624, 0, palette, 0.89, true);
  contactShadow(parent, 0, 0, 0.713, 0.695, 0.013, 0.36, 4, 0.347);
}
function diningChair(parent: any, palette: any, model: string, x: number, z: number, rotation: number): void {
  const parent2 = addGroup(parent, x, 0, z, rotation);
  const offset = model === "bistro";
  const material = oakMaterial(palette.wood);
  const material2 = fabricMaterial(offset ? palette.ivory : palette.seat, "boucle");
  for (let value of [-1, 1])
    for (let value2 of [-1, 1]) {
      const group = addGroup(parent2, value * 0.207, 0, value2 * 0.211);
      if (offset) {
        addBox(group, material, 0, 0.219, 0, 0.037, 0.441, 0.036, 0.002).rotation.set(
          -value2 * 0.053,
          0,
          value * 0.046,
        );
      } else {
        addRod(
          parent2,
          material,
          [value * 0.209, 0.009, value2 * 0.207],
          [value * 0.175, 0.427, value2 * 0.179],
          0.015,
          0.027,
          8,
        );
      }
      contactShadow(parent2, value * 0.209, value2 * 0.207, 0.121, 0.121, 0.01, 0.36, 2);
    }
  if (offset) {
    const material3 = polishedMetal("#ad9066", 0.433);
    upholsteryShell(parent2, material2, 0, 0.478, 0.014, 0.509, 0.134, 0.515, 0.041, {
      loft: 0.009,
      rumple: 0.0017,
      seed: 3.12,
      welt: 0.0026,
      align: -0.4,
    });
    const callback = (input: number) =>
      0.036 * Math.cos(PI * input * 0.913) - 0.021 * Math.exp(-((Math.abs(input) - 0.77) ** 2) / 0.026);
    upholsteryShell(parent2, material2, 0, 0.774, -0.222, 0.533, 0.72, 0.091, 0.04, {
      axis: 2,
      loft: 0.016,
      rumple: 0.0018,
      seed: 2.04,
      welt: 0.002,
      align: 0.15,
      shape: (input, input2, input3, input4) => {
        input[1] += callback(input2) * Math.pow(0.5 + 0.5 * input3, 1.3);
        input[2] += 0.087 * input2 * input2 - 0.046 * input3;
        input[0] *= 1 + 0.031 * input3;
      },
    });
    for (let value of [-1, 1]) {
      const value2 = upholsteryShell(
        parent2,
        material2,
        value * 0.249,
        0.839,
        -0.15,
        0.063,
        0.555,
        0.133,
        0.027,
        {
          axis: 0,
          seed: 2 * value,
          loft: 0.006,
          welt: 0.002,
          rumple: 0.0013,
          shape: (input, input2, input3, input4) => {
            input[1] += 0.017 * input2 - 0.014 * input2 * input2;
            input[2] -= 0.033 * input3 - 0.021 * input2 * input3;
            input[0] += value * 0.011 * input3;
          },
        },
      );
      value2.rotation.y = value * 0.286;
      for (let index = 0; index < 23; index++)
        addEllipsoid(
          parent2,
          material3,
          value * (0.268 + 9e-4 * index),
          0.576 + index * 0.0237,
          -0.079 - 85e-5 * index,
          0.0039,
          0.0039,
          0.0039,
          7,
        );
      addBox(parent2, material, value * 0.204, 0.169, 0.001, 0.019, 0.024, 0.42, 0.003);
    }
    for (let index = 0; index <= 25; index++) {
      const offset2 = index / 12.5 - 1;
      addEllipsoid(
        parent2,
        material3,
        0.252 * offset2,
        1.116 + callback(offset2),
        -0.311 + 0.077 * offset2 * offset2,
        0.004,
        0.004,
        0.004,
        6,
      );
    }
    addBox(parent2, material, 0, 0.169, -0.197, 0.414, 0.024, 0.023, 0.002);
  } else {
    addVessel(parent2, material, 0, 0.431, 0, 0.235, 0.049, 0.018, 32);
    addVessel(parent2, material2, 0, 0.48, 0, 0.219, 0.063, 0.028, 36);
    for (let value of [-1, 1])
      addRod(parent2, material, [value * 0.147, 0.432, -0.135], [value * 0.165, 0.81, -0.18], 0.017, 0.014);
    addTube(
      parent2,
      material,
      [
        [0.224, 0.766, 0.011],
        [0.215, 0.81, -0.112],
        [0.149, 0.818, -0.217],
        [0, 0.819, -0.246],
        [-0.149, 0.818, -0.217],
        [-0.214, 0.81, -0.115],
        [-0.224, 0.766, 0.011],
      ],
      0.025,
    );
    for (let value of [-1, 1])
      addRod(parent2, material, [value * 0.086, 0.468, -0.19], [0, 0.811, -0.218], 0.015, 0.012);
  }
  contactShadow(parent2, 0, 0.02, 0.667, 0.658, 0.013, 0.236, 3, 0.273);
}
function diningTable(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const offset = model === "bistro";
  const offset2 = model === "refectory";
  const material = offset2 ? oakMaterial(color || palette.wood) : veinedStone(color || "#eee9e0");
  const material2 = offset2
    ? oakMaterial(palette.wood)
    : offset
      ? veinedStone("#d3c9bc")
      : oakMaterial(palette.wood);
  if (offset2) {
    addBox(parent, material, 0, 0.741, 0, 0.765, 0.059, 1.422, 0.018, 2);
    for (let value of [-1, 1])
      for (let value2 of [-1, 1]) {
        addRod(
          parent,
          material2,
          [value * 0.324, 0.006, value2 * 0.627],
          [value * 0.294, 0.716, value2 * 0.591],
          0.027,
          0.043,
          10,
        );
        diningChair(
          parent,
          palette,
          model,
          0.641 * value,
          value2 * 0.354,
          (-value * PI) / 2 + 0.047 * value2,
        );
      }
    contactShadow(parent, 0, 0, 1.18, 1.789, 0.011, 0.259, 4, 0.27);
  } else {
    addLathe(
      parent,
      material2,
      0,
      0,
      0,
      [
        [0, 0.006],
        [0.306, 0.006],
        [0.314, 0.017],
        [0.31, 0.038],
        [0.265, 0.061],
        [0.146, 0.121],
        [0.094, 0.211],
        [0.086, 0.58],
        [0.148, 0.67],
        [0.23, 0.707],
        [0.234, 0.714],
        [0, 0.716],
      ],
      40,
    );
    addVessel(parent, material, 0, 0.743, 0, 0.495, 0.053, 0.009, 58);
    contactShadow(parent, 0, 0, 1.24, 1.24, 0.012, 0.251, 2, 0.34);
    for (let value of [-1, 1])
      diningChair(
        parent,
        palette,
        model,
        0.011 * value,
        (offset ? 0.733 : 0.63) * value,
        value === 1 ? PI - 0.087 : -0.084,
      );
    if (!offset)
      for (let value of [-1, 1])
        diningChair(parent, palette, model, 0.63 * value, 0, value === 1 ? -PI / 2 : PI / 2);
  }
  if (offset) {
    const material3 = cachedMaterial("Clear stemware", {
      color: "#def2fa",
      roughness: 0.093,
      metalness: 0.453,
      transparent: true,
      opacity: 0.253,
      depthWrite: false,
    });
    const material4 = cachedMaterial("Cut rim", {
      color: "#fcffff",
      roughness: 0.15,
      transparent: true,
      opacity: 0.687,
      depthWrite: false,
    });
    const group = addGroup(parent, 0, 0.771, 0.014, 0.291);
    addBox(group, polishedMetal("#a5a39d", 0.331), 0, 0.007, 0, 0.383, 0.013, 0.193, 0.005);
    addBox(group, matteMaterial("#ebe8e2", 0.31), 0, 0.015, 0, 0.379, 0.006, 0.189, 0.002);
    for (let index = 0; index < 3; index++)
      addBox(
        group,
        matteMaterial(["#9e8879", "#ede5cb", "#ac806b"][index]),
        0.067,
        0.024 + 0.009 * index,
        0,
        0.137,
        0.008,
        0.085,
        0.002,
      ).rotation.y = 0.019 + index * 0.06;
    for (let value of [-1, 1]) {
      const parent2 = addGroup(parent, value * 0.163, 0.77, -value * 0.124);
      addVessel(parent2, material3, 0, 0.003, 0, 0.044, 0.005, 0.002);
      addDisc(parent2, material4, 0, 0.005, 0, 0.043, 94e-5);
      addCylinder(parent2, material4, 0, 0.066, 0, 0.0026, 0.122, 0.0038, 10);
      addLathe(parent2, doubleSided(material3), 0, 0.122, 0, [
        [0.002, 0],
        [0.013, 0.009],
        [0.059, 0.077],
        [0.058, 0.078],
        [0.011, 0.009],
        [0.002, 0],
      ]);
      addDisc(parent2, material4, 0, 0.2, 0, 0.058, 93e-5, 32);
      contactShadow(parent2, 0, 0, 0.099, 0.094, 0.001, 0.124, 2);
    }
  } else {
    if (offset2) {
      flowerBouquet(parent, 0, 0.778, 0, palette, 0.85);
    } else {
      vase(parent, 0, 0.771, 0, 0.264, palette.accent);
    }
  }
}
const paperWhite = matteMaterial("#f9f4ed", 0.206);
function desk(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const material = oakMaterial(color || palette.wood);
  const material2 = model === "writing" ? material : bronzeMaterial();
  addBox(parent, material, 0, 0.748, 0, 1.292, 0.063, 0.578, 0.014);
  for (let value of [-1, 1]) {
    for (let value2 of [-1, 1])
      addRod(
        parent,
        material2,
        [0.575 * value, 0.012, 0.226 * value2],
        [0.551 * value, 0.722, 0.204 * value2],
        0.018,
        0.024,
      );
    addRod(parent, material2, [0.573 * value, 0.084, 0.226], [0.573 * value, 0.084, -0.226], 0.014);
  }
  addBox(parent, material, 0, 0.664, -0.019, 1.085, 0.114, 0.514, 0.01);
  for (let value of [-1, 1])
    addBox(parent, material, value * 0.268, 0.669, 0.246, 0.524, 0.094, 0.018, 0.003);
  if (model === "work") {
    desktopComputer(parent);
    floorPlant(parent, -0.476, 0.78, -0.096, 0.259);
  } else {
    bookStack(parent, -0.412, 0.785, -0.063, palette, 0.069, 3);
    addBox(parent, matteMaterial(palette.ivory), 0.003, 0.784, 0.09, 0.263, 0.009, 0.185).rotation.y = 0.146;
    addRod(parent, brassMaterial(), [0.113, 0.792, 0.134], [0.063, 0.792, 0.009], 0.006);
  }
  addRod(parent, brassMaterial(), [0.47, 0.783, -0.144], [0.47, 1.081, -0.144], 0.013);
  addVessel(parent, brassMaterial(), 0.47, 0.794, -0.144, 0.086, 0.023);
  globeBulb(parent, 0.47, 1.11, -0.144, 0.101);
  diningChair(parent, palette, "oak", 0, model === "writing" ? 0.414 : 0.559, PI);
  contactShadow(parent, 0, 0.005, 1.513, 0.841, 0.012, 0.232, 4, 0.33);
}
function cabinet(parent: any, palette: any, model: string, color: string | null | undefined): void {
  const material = oakMaterial(color || palette.wood);
  if (model === "shelf") {
    for (let value of [-1, 1])
      for (let value2 of [-1, 1])
        addRod(
          parent,
          brassMaterial(),
          [value * 0.557, 0.007, value2 * 0.158],
          [value * 0.557, 1.913, value2 * 0.158],
          0.014,
        );
    for (let index = 0; index < 6; index++) {
      const y = 0.124 + index * 0.351;
      addBox(parent, material, 0, y, 0, 1.168, 0.04, 0.352, 0.007);
      if (index === 5) break;
      const value = index % 2 ? 1 : -1;
      const random = seededRandom(index + 7);
      for (let index2 = 0; index2 < 7; index2++) {
        const height = 0.179 + random() * 0.108;
        addBox(
          parent,
          [palette.ink, palette.ivory, palette.accent, palette.pop, palette.main][(index2 + index) % 5],
          value * (0.502 - index2 * 0.047),
          y + 0.023 + height / 2,
          0,
          0.044,
          height,
          0.23,
          0.002,
        );
        addBox(
          parent,
          brassMaterial(),
          value * (0.502 - index2 * 0.047),
          y + 0.059,
          0.117,
          0.034,
          0.005,
          0.002,
        );
      }
      if (index % 3 === 1) {
        bookStack(parent, -value * 0.234, y + 0.022, 0, palette, 0.017, 4);
      } else {
        if (index === 2) {
          floorPlant(parent, -value * 0.311, y + 0.022, 0, 0.282);
        } else {
          vase(parent, -value * 0.263, y + 0.022, 0, 0.232, palette.ivory, index % 3);
        }
      }
    }
  } else {
    addBox(parent, material, 0, 0.446, 0, 1.276, 0.622, 0.386, 0.019, 2);
    for (let value of [-1, 1])
      for (let value2 of [-1, 1])
        addRod(
          parent,
          brassMaterial(),
          [value * 0.561, 0.005, value2 * 0.145],
          [value * 0.561, 0.154, value2 * 0.145],
          0.012,
        );
    for (let index = 0; index < 3; index++) {
      addBox(parent, material, (index - 1) * 0.415, 0.441, 0.199, 0.406, 0.574, 0.026, 0.004);
      addRod(
        parent,
        brassMaterial(),
        [(index - 1) * 0.415, 0.475, 0.21],
        [(index - 1) * 0.415, 0.475, 0.238],
        0.018,
      );
    }
    bookStack(parent, -0.345, 0.762, 0.009, palette, 0.016, 3);
    vase(parent, 0.379, 0.763, -0.008, 0.346, palette.accent, 1);
    woodBowl(parent, 0.126, 0.765, 0, palette);
  }
  contactShadow(parent, 0, 0, 1.481, 0.781, 0.014, 0.32, 5, 0.41);
}
function buildFurniture(parent: any, item: any, palette: any) {
  const { id: itemId, kind, color, scale = 1, x: x2, z, a: angle, y = 0 } = item;
  const group = addGroup(parent, x2, y, z, angle, furnitureCatalog[kind].label);
  group.userData.item = itemId;
  group.scale.setScalar(scale);
  const { form, w: width, d: depth, h: height } = furnitureCatalog[kind];
  switch (form) {
    case "bed":
      bed(group, palette, kind, color);
      break;
    case "side":
      sideTable(group, palette, kind, color, itemId);
      break;
    case "dining":
      diningTable(group, palette, kind, color);
      break;
    case "desk":
      desk(group, palette, kind, color);
      break;
    case "cabinet":
      cabinet(group, palette, kind, color);
      break;
    case "armchair":
      armchair(group, palette, kind, color);
      break;
    case "sofa":
      sofa(group, palette, kind, color);
      break;
    case "coffee":
      coffeeTable(group, palette, kind, color);
      break;
    case "green":
      if (kind === "plinth") {
        plantStand(group, palette, color);
      } else {
        floorPlant(
          group,
          0,
          0.012,
          0,
          kind === "olive" ? 1.58 : 0.89,
          kind === "olive" ? 1 : 0,
          color || palette.ivory,
        );
        contactShadow(group, 0, 0, 0.623, 0.623, 0.014, 0.42, 2);
      }
      break;
    case "lighting":
      tableLamp(group, palette, kind === "shade" ? 1 : 0, color);
      break;
    case "rug":
      rug(group, kind, palette, width, depth ?? 0, color);
      break;
    case "art":
      artFrame(group, kind, palette, width, height ?? 0, color, item.image);
      break;
  }
  return mergeStatics(group);
}

export { buildFurniture };
