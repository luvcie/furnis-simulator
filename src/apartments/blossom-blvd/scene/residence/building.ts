import {
  BufferGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { floorAreas } from "../rooms.ts";
import { doorways, fittedStorage, wallRects, windowRects, windowSpans } from "../shell.ts";
import { PI, tau, wallHeight } from "../math.ts";
import { facadePlane, facadeInset } from "../lighting/window-visibility.ts";
import { paintTexture, cachedTexture } from "../materials/textures.ts";
import {
  cachedMaterial,
  matteMaterial,
  polishedMetal,
  brassMaterial,
  nickelMaterial,
} from "../materials/library.ts";
import {
  addGroup,
  addMesh,
  addBox,
  addPlane,
  addCylinder,
  addEllipsoid,
  addDisc,
  addRod,
  addTube,
  addLathe,
  addVessel,
  roundedRectShape,
  addRoundedSlab,
  mergeStatics,
  freezeStaticTree,
} from "../geometry/primitives.ts";
import { contactShadow } from "../materials/contact-shadows.ts";
import { sprigBouquet } from "./decor.ts";
import {
  plankOak,
  tileMaterial,
  polishedNickel,
  darkMetal,
  grainTexture,
  quartzWorktop,
  brushedAppliance,
  roundedRectPoints,
  closedPath,
} from "../materials/finishes.ts";

const trimWhite = "#fffdf8";
const trimWarm = "#faf9f6";
const revealDark = "#34383a";
const wallThickness = 0.231;
function buildResidence(parent: any) {
  const parent2 = addGroup(parent, 0, 0, 0, 0, "Residence 1.2 B");
  const oakAndTileGroup = addGroup(parent2, 0, 0, 0, 0, "Oak and tile");
  const parent3 = addGroup(parent2, 0, 0, 0, 0, "Lower walls");
  const parent4 = addGroup(parent2, 0, 0, 0, 0, "Ceiling");
  const cuts: Array<{ g: any; x0: number; z0: number; x1: number; z1: number; axis: string; support?: any }> = [];
  const mirrors: any[] = [];
  const glazing: any[] = [];
  const material = cachedMaterial("Walls", { color: "#f4f1ec", roughness: 0.91 });
  const material2 = cachedMaterial("Ceiling plaster", { color: "#f9f9f7", roughness: 0.935 });
  const material3 = plankOak();
  const material4 = tileMaterial("hex");
  const material5 = matteMaterial("#9e9483");
  const callback = (
    name: string,
    input: number,
    input2: number,
    se: number,
    ue: number,
    xe: string | null = null,
  ) => {
    const group = addGroup(parent2, 0, 0, 0, 0, name);
    cuts.push({
      g: group,
      x0: input,
      z0: input2,
      x1: se,
      z1: ue,
      axis: xe || (se - input > ue - input2 ? "z" : "x"),
    });
    return group;
  };
  function callback2(input: number, input2: number, input3: number, se: number, ue: any, xe: number) {
    const offset = input3 - input;
    const oe = se - input2;
    const geometry2 = new PlaneGeometry(offset, oe);
    geometry2.rotateX(-PI / 2);
    geometry2.translate((input3 + input) * 0.5, xe, (se + input2) * 0.5);
    const { uv: te, position: ce } = geometry2.attributes;
    const Me = ue === material4 ? 0.94 : 4.56;
    for (let he = 0; he < te.count; he++) te.setXY(he, ce.getZ(he) / Me, -ce.getX(he) / Me);
    return addMesh(oakAndTileGroup, geometry2, ue, 0, 0, 0, false);
  }
  const entries = [
    [-0.112, -0.051],
    [4.127, -0.051],
    [4.127, 1.086],
    [6.088, 1.086],
    [6.088, 0.402],
    [10.501, 0.402],
    [10.501, 2.823],
    [8.589, 2.823],
    [8.589, 2.309],
    [8.261, 2.309],
    [8.261, 11.421],
    [-0.112, 11.421],
  ];
  const value = new Shape(entries.map(([entry, entry2]) => new Vector2(entry, -entry2)));
  const geometry = new ShapeGeometry(value);
  geometry.rotateX(-PI / 2);
  const { uv, position } = geometry.attributes;
  for (let index = 0; index < uv.count; index++)
    uv.setXY(index, position.getZ(index) / 4.56, -position.getX(index) / 4.56);
  addMesh(oakAndTileGroup, geometry, material3, 0, 0, 0, false);
  callback2(5.5, 2.32, 8.25, 6.6, material4, 0.002);
  for (let [floorArea, floorArea2, floorArea3, se] of floorAreas) {
    const ue = addBox(
      oakAndTileGroup,
      material5,
      (floorArea + floorArea3) / 2,
      -0.083,
      (floorArea2 + se) / 2,
      floorArea3 - floorArea,
      0.16,
      se - floorArea2,
    );
    ue.castShadow = false;
    const xe = addBox(
      parent4,
      material2,
      (floorArea + floorArea3) / 2,
      wallHeight + 0.05,
      (floorArea2 + se) / 2,
      floorArea3 - floorArea + 0.14,
      0.1,
      se - floorArea2 + 0.14,
    );
    xe.castShadow = false;
  }
  const material6 = new MeshBasicMaterial({ color: "#efe8dd" });
  const cutEdgesGroup = addGroup(parent2, 0, 0, 0, 0, "Cut edges");
  for (let [component, [component2, component3, se, ue]] of wallRects.entries()) {
    const xe = (component2 + se) * 0.5;
    const z = (component3 + ue) * 0.5;
    const oe = se - component2;
    const offset = ue - component3;
    const te = callback("Wall " + (component + 1), component2, component3, se, ue);
    const ce = (component % 6) * 15e-5;
    addBox(parent3, material, xe, (wallThickness - 0.16) / 2, z, oe + ce, wallThickness + 0.16, offset + ce);
    addBox(
      te,
      material,
      xe,
      (wallThickness + wallHeight) / 2,
      z,
      oe + ce,
      wallHeight - wallThickness,
      offset + ce,
    );
    addBox(parent3, trimWarm, xe, 0.063, z, oe + 0.036 + ce, 0.126, offset + 0.036 + ce, 0.005);
    addBox(parent3, trimWarm, xe, 0.128, z, oe + 0.022 + ce, 0.01, offset + 0.022 + ce, 0.003);
    addBox(
      cutEdgesGroup,
      material6,
      xe,
      wallThickness + 0.002,
      z,
      oe + 0.002,
      0.004,
      offset + 0.002,
    ).castShadow = false;
  }
  const material7 = new MeshStandardMaterial({
    color: 14084077,
    roughness: 0.1,
    metalness: 0.16,
    transparent: true,
    opacity: 0.024,
    depthWrite: false,
    side: DoubleSide,
  });
  (material7 as any).defines = { ...(material7 as any).defines, WINDOW_PANE: 1 };
  for (let [windowRectIndex, [component, component2, se, ue]] of windowSpans.entries()) {
    const xe = windowRects[windowRectIndex];
    const offset = component === "west";
    const oe = se - component2;
    const PI2 = offset ? PI / 2 : PI;
    const te = offset ? facadePlane.west : (component2 + se) / 2;
    const ce = offset ? (component2 + se) / 2 : facadePlane.south;
    const Me = callback("Window " + (windowRectIndex + 1), xe[0], xe[1], xe[2], xe[3]);
    glazing.push(Me);
    const he = addGroup(Me, te, 0, ce, PI2);
    const Ee = addGroup(parent3, te, 0, ce, PI2);
    addBox(Ee, material, 0, (wallThickness - 0.16) / 2, 0, oe, wallThickness + 0.16, 0.215);
    addBox(Ee, trimWarm, 0, 0.064, 0, oe, 0.128, 0.244, 0.004);
    addBox(he, material, 0, (0.766 + wallThickness) / 2, 0, oe, 0.766 - wallThickness, 0.215);
    addBox(he, trimWhite, 0, 0.778, 0.028, oe + 0.016, 0.034, 0.307, 0.006);
    addBox(he, trimWarm, 0, 0.757, 0.071, oe + 0.012, 0.013, 0.171, 0.004);
    addBox(he, material, 0, 2.66, 0, oe, 0.14, 0.223);
    const je = 0.803;
    const amount = 2.595;
    const le = (je + amount) * 0.5;
    const ae = amount - je;
    for (let ee = 0; ee < ue; ee++) {
      const de = oe / ue;
      const fe = (ee - (ue - 1) / 2) * de;
      for (let Be of [-1, 1]) {
        addBox(he, revealDark, fe + Be * (de / 2 - 0.048), le, -0.033, 0.012, ae - 0.088, 0.028);
        addBox(he, trimWarm, fe + Be * (de / 2 - 0.023), le, -0.007, 0.045, ae, 0.111, 0.004);
        addBox(he, trimWarm, fe + Be * (de / 2 - 0.034), le, 0.017, 0.016, ae - 0.084, 0.071, 0.002);
        addBox(he, revealDark, fe, le + Be * (ae / 2 - 0.064), -0.034, de - 0.087, 0.012, 0.025);
        addBox(he, trimWarm, fe, le + Be * (ae / 2 - 0.029), -0.007, de, 0.058, 0.111, 0.003);
      }
      const plane = addPlane(he, material7, fe, le, -facadeInset, de - 0.097, ae - 0.123);
      plane.userData.effect = true;
      if (ee < ue - 1) {
        addBox(he, trimWhite, fe + de / 2 - 0.048, 1.51, 0.062, 0.026, 0.18, 0.036, 0.006);
        addRod(
          he,
          nickelMaterial(),
          [fe + de / 2 - 0.048, 1.57, 0.078],
          [fe + de / 2 - 0.048, 1.45, 0.101],
          0.01,
        );
      }
    }
    addCylinder(he, trimWarm, 0, 2.598, 0.09, 0.041, oe - 0.024, void 0, 22).rotation.z = PI / 2;
    addBox(he, matteMaterial("#f5f0e6"), 0, 2.547, 0.11, oe - 0.022, 0.071, 0.016);
    addBox(he, trimWarm, 0, 2.51, 0.11, oe - 0.022, 0.014, 0.017);
    if (windowRectIndex === 5) {
      sprigBouquet(he, -0.795, 0.796, 0.094, 3);
    }
    const re = oe * 0.5 - 0.019;
    addTube(
      he,
      matteMaterial("#eeeae3"),
      [
        [re, 2.593, 0.126],
        [re - 0.002, 1.672, 0.121],
        [re - 0.006, 1.641, 0.12],
        [re - 0.013, 1.657, 0.12],
        [re - 0.017, 2.593, 0.126],
      ],
      0.00185,
      false,
      32,
      5,
    );
    addCylinder(he, trimWarm, re - 0.01, 1.693, 0.123, 0.0042, 0.052, void 0, 10);
    if (windowRectIndex === 1) {
      const ee = polishedMetal("#a7603f", 0.32);
      const de = addGroup(he, 0.236, 0.795, 0.077, -0.08);
      addLathe(de, ee, 0, 0, 0, [
        [0, 0],
        [0.05, 0],
        [0.061, 0.012],
        [0.055, 0.111],
        [0.053, 0.116],
        [0.047, 0.112],
        [0.048, 0.079],
      ]);
      addCylinder(de, "#663f29", 0, 0.093, 0, 0.049, 0.004);
      addRod(de, ee, [0.045, 0.02, 0], [0.19, 0.126, 0], 0.015, 0.006);
      addTube(
        de,
        ee,
        [
          [-0.056, 0.024, 0],
          [-0.089, 0.028, 0],
          [-0.11, 0.083, 0],
          [-0.104, 0.12, 0],
          [-0.075, 0.122, 0],
          [-0.055, 0.094, 0],
        ],
        0.0046,
      );
    }
    mergeStatics(Me);
  }
  for (let [doorway, doorway2, doorway3, se] of doorways) {
    const ue = doorway === "x";
    const xe = ue ? doorway2 : (doorway3 + se) / 2;
    const doorway22 = ue ? (doorway3 + se) / 2 : doorway2;
    const oe = se - doorway3;
    const rotation = ue ? PI / 2 : 0;
    const te = ue ? 0.095 : oe / 2 + 0.06;
    const ce = ue ? oe / 2 + 0.06 : 0.095;
    const Me = callback("Open doorway", xe - te, doorway22 - ce, xe + te, doorway22 + ce, doorway);
    const he = addGroup(Me, xe, 0, doorway22, rotation);
    addBox(he, material, 0, (wallHeight + 2.23) / 2, 0, oe + 0.003, wallHeight - 2.23, 0.1195);
    addBox(he, trimWarm, 0, 2.22, 0, oe + 0.11, 0.079, 0.177, 0.005);
    for (let Ee of [-1, 1]) {
      const je = addGroup(parent3, xe, 0, doorway22, rotation);
      for (let [parent8, le, ae] of [
        [je, wallThickness / 2, wallThickness],
        [he, (wallThickness + 2.21) * 0.5, 2.21 - wallThickness],
      ] as Array<[any, number, number]>) {
        addBox(parent8, trimWarm, Ee * (oe / 2 + 0.012), le, 0, 0.063, ae, 0.164, 0.003);
        addBox(parent8, trimWarm, Ee * (oe / 2 - 0.018), le, 0, 0.02, ae, 0.045, 0.002);
      }
      if (Ee === 1) {
        addBox(he, nickelMaterial(), oe / 2 - 0.023, 0.988, 0.047, 0.006, 0.063, 0.03);
      }
    }
    mergeStatics(Me);
  }
  for (let [fittedStorage2, fittedStorage3, fittedStorage4, se, ue, xe] of fittedStorage) {
    const value2 = callback("Fitted storage", fittedStorage2, fittedStorage3, fittedStorage4, se);
    const oe = ue === "west" ? se - fittedStorage3 : fittedStorage4 - fittedStorage2;
    const value3 = ue === "west" ? fittedStorage4 - fittedStorage2 : se - fittedStorage3;
    for (let [te, ce, Me] of [
      [parent3, wallThickness * 0.5, wallThickness],
      [value2, (wallHeight + wallThickness) * 0.5, wallHeight - wallThickness],
    ] as Array<[any, number, number]>) {
      const he = addGroup(
        te,
        (fittedStorage2 + fittedStorage4) / 2,
        0,
        (fittedStorage3 + se) / 2,
        ue === "west" ? -PI / 2 : 0,
      );
      addBox(he, "#a7a198", 0, ce, 0, oe, Me, value3 - 0.055);
      for (let Ee = 0; Ee < xe; Ee++) {
        const je = -oe / 2 + ((Ee + 0.5) * oe) / xe;
        addBox(he, trimWarm, je, ce, value3 / 2 - 0.011, oe / xe - 0.006, Me, 0.038, 0.002);
        if (te === value2) {
          const offset = je + (oe / xe) * (Ee === 0 ? 0.35 : -0.35);
          addRod(
            he,
            brassMaterial(),
            [offset, 0.95, value3 / 2 + 0.04],
            [offset, 1.18, value3 / 2 + 0.04],
            0.008,
          );
          for (let le of [0.96, 1.17])
            addRod(
              he,
              brassMaterial(),
              [offset, le, value3 / 2 + 0.01],
              [offset, le, value3 / 2 + 0.04],
              0.006,
            );
        }
      }
      if (te === value2) {
        addBox(he, material, 0, 2.51, value3 / 2, oe, 0.444, 0.056);
      } else {
        addBox(he, trimWarm, 0, 0.048, value3 / 2, oe, 0.093, 0.036);
      }
    }
    mergeStatics(value2);
  }
  const parent5 = callback("Entry door", 10.4, 1.79, 10.52, 2.77);
  const parent6 = addGroup(parent5, 10.49, 0, 2.267, -PI / 2);
  addBox(parent6, material, 0, 2.469, 0, 1.03, 0.53, 0.142);
  addBox(parent6, "#cec7bb", 0, 1.108, 0, 0.938, 2.216, 0.084);
  for (let value2 of [-1, 1]) addBox(parent6, trimWarm, 0.477 * value2, 1.111, 0.045, 0.057, 2.23, 0.068);
  addBox(parent6, trimWarm, 0, 2.212, 0.049, 1.01, 0.067, 0.071);
  addCylinder(parent6, polishedMetal("#716456"), 0, 1.52, 0.055, 0.016, 0.024).rotation.x = PI / 2;
  addBox(parent6, brassMaterial(), 0.363, 1, 0.062, 0.063, 0.155, 0.036, 0.005);
  addRod(parent6, brassMaterial(), [0.361, 1, 0.099], [0.21, 1, 0.099], 0.013);
  mergeStatics(parent5);
  function mirror(
    parent8: any,
    x2: number,
    y2: number,
    se: number,
    ue: number,
    xe: number,
    rotation = 0,
    oe = 0.5,
  ) {
    const mirrorGroup = addGroup(parent8, x2, y2, se, rotation, "Mirror");
    const te = Math.min(oe, ue / 2, xe / 2);
    addRoundedSlab(mirrorGroup, brassMaterial(), 0, 0, 0, ue, xe, 0.036, te, 0.002);
    const ce = roundedRectShape(ue - 0.017, xe - 0.017, te - 0.0085);
    const Me = new ShapeGeometry(ce, 26);
    const he = matchMedia("(pointer:coarse)").matches;
    const Ee = new Reflector(Me, {
      textureWidth: he ? 768 : 1152,
      textureHeight: he ? 1088 : 1664,
      clipBias: 0.001,
      color: 11053479,
      multisample: 0,
    });
    Ee.position.z = 0.023;
    Ee.userData.effect = true;
    Ee.renderOrder = 2;
    Ee.layers.set(2);
    const je = addMesh(mirrorGroup, Me, polishedMetal("#b6c0bb", 0.2), 0, 0, 0.021, false);
    je.userData.separate = true;
    Ee.userData.back = je.uuid;
    mirrorGroup.add(Ee);
    mirrors.push(Ee);
    return Ee;
  }
  const cut = cuts.find((cut3) => cut3.x0 === 2.47 && cut3.z0 === 8.14)!;
  mirror(cut.g, 2.851, 1.492, 8.111, 0.71, 1.192, PI);
  const cut2 = cuts.find((cut3) => cut3.x0 === -0.26 && cut3.z0 === 7.57)!;
  const parent7 = addGroup(cut2.g, 0.602, 0, 7.558, PI);
  addBox(parent7, trimWarm, 0, 1.19, 0, 0.54, 1.15, 0.032, 0.007);
  addBox(parent7, trimWhite, 0, 2.18, 0.005, 0.53, 0.218, 0.018, 0.004);
  addBox(parent7, "#7a7772", 0, 2.18, 0.016, 0.47, 0.163, 0.009);
  for (let index = 0; index < 10; index++)
    addBox(parent7, trimWarm, 0, 2.106 + index * 0.016, 0.024, 0.473, 0.008, 0.013);
  for (let x2 of [-0.135, 0, 0.135]) addBox(parent7, trimWarm, x2, 2.18, 0.025, 0.008, 0.164, 0.013);
  addBox(cut2.g, matteMaterial("#f7f8f4"), 1.197, 1.39, 7.82, 0.036, 0.087, 0.123, 0.012);
  addBox(cut2.g, "#8b8e88", 1.218, 1.39, 7.82, 0.006, 0.049, 0.083);
  const entries2 = [
    [2.9, 8.124, PI],
    [2.54, 3.8, 0],
    [3.15, 0.015, 0],
    [8.174, 7.66, -PI / 2],
    [4.704, 6.3, -PI / 2],
    [1.1, 3.797, 0],
  ];
  for (let [x2, z, rotation] of entries2) {
    const se = addGroup(host(x2, z, rotation) || parent3, x2, 0.294, z, rotation);
    addBox(se, trimWhite, 0, 0, 0, 0.071, 0.116, 0.008, 0.004);
    for (let ue of [-0.025, 0.025])
      for (let xe of [-1, 1]) addBox(se, "#898177", xe * 0.009, ue, 0.005, 0.003, 0.015, 0.002);
  }
  const material8 = cachedMaterial("Opal ceiling glass", {
    color: "#fffcf1",
    emissive: "#fff4d8",
    emissiveIntensity: 0.38,
  });
  for (let [x2, z] of [
    [1.33, 9.57],
    [1.77, 1.91],
    [6.61, 9.23],
    [6.55, 3.21],
    [6.54, 5.61],
    [5.13, 1.69],
    [8.97, 1.85],
    [3.86, 4.82],
  ]) {
    addCylinder(parent4, trimWarm, x2, wallHeight - 0.023, z, 0.182, 0.043, 0.18, 38).castShadow = false;
    addCylinder(parent4, material8, x2, wallHeight - 0.05, z, 0.158, 0.027, 0.153, 38).castShadow = false;
  }
  addBox(parent4, material, 3.47, wallHeight - 0.14, 8.217, 1.98, 0.28, 0.35, 0.005).castShadow = false;
  addBox(parent4, trimWhite, 3.77, wallHeight - 0.032, 9.86, 0.03, 0.048, 1.62, 0.008).castShadow = false;
  for (let index = 0; index < 4; index++) {
    const z = 9.23 + index * 0.41;
    addRod(parent4, trimWarm, [3.77, wallHeight - 0.04, z], [3.77, wallHeight - 0.13, z], 0.012);
    const se = addGroup(parent4, 3.77, wallHeight - 0.131, z);
    se.rotation.z = index % 2 ? 0.29 : -0.29;
    addCylinder(se, trimWarm, 0, -0.048, 0, 0.044, 0.1, 0.058);
    addCylinder(se, material8, 0, -0.098, 0, 0.048, 0.006);
  }
  mergeStatics(oakAndTileGroup);
  mergeStatics(parent3);
  mergeStatics(parent4);
  mergeStatics(cutEdgesGroup);
  parent4.traverse((node) => (node.castShadow = false));
  const firstPersonBatch = addGroup(parent2, 0, 0, 0, 0, "First-person shell batch");
  firstPersonBatch.visible = false;
  firstPersonBatch.userData.mergedBatch = true;
  const batchedCutMeshes: any[] = [];
  function bakeFirstPersonBatch() {
    for (let { g } of cuts) {
      mergeStatics(g);
    }
    firstPersonBatch.clear();
    batchedCutMeshes.length = 0;
    parent2.updateWorldMatrix(true, true);
    for (let { g } of cuts) {
      g.traverse((child: any) => {
        if (
          !child.isMesh ||
          child.isReflector ||
          child.userData.separate ||
          child.userData.effect ||
          child.material?.transparent ||
          child.material?.defines?.WINDOW_PANE
        ) {
          return;
        }
        const clone = new Mesh(child.geometry.clone(), child.material);
        clone.castShadow = child.castShadow;
        clone.receiveShadow = child.receiveShadow;
        clone.renderOrder = child.renderOrder;
        clone.applyMatrix4(child.matrixWorld);
        firstPersonBatch.add(clone);
        batchedCutMeshes.push(child);
      });
    }
    mergeStatics(firstPersonBatch);
    freezeStaticTree(parent2, true);
  }
  function support(green: any, input: number, input2: number, se: number): void {
    const ue = host(input, input2, se);
    const xe = cuts.find((cut3) => cut3.g === green);
    if (xe && ue && ue !== green) {
      xe.support = ue;
    }
  }
  function update(mode: string, input: { x: number; z: number }, node: any, se = false, ue = false): boolean {
    const xe = mode === "first";
    const offset = mode === "plan";
    parent4.visible = xe;
    cutEdgesGroup.visible = offset && !se;
    if (offset) {
      node.layers.disable(2);
    } else {
      node.layers.enable(2);
    }
    let oe = false;
    const offset2 = node.position.x - input.x;
    const te = node.position.z - input.z;
    const ce = Math.min(1, (wallHeight + 0.05) / Math.max(node.position.y, 0.01));
    const Me = Math.hypot(offset2, te);
    const he = 0.182;
    function Ee(input2: number, le: number, ae: number, re: number, ee = Math.max(0.36, Me * 0.292)): boolean {
      let de = 0;
      let fe = ce;
      const callback3 = (Be: number, Xe: number): boolean =>
        Math.abs(Xe) < 1e-9
          ? Be <= 0
          : (Xe > 0 ? (de = Math.max(de, Be / Xe)) : (fe = Math.min(fe, Be / Xe)), de <= fe);
      return (
        callback3(input2 - input.x - he, offset2 + ee) &&
        callback3(input.x - ae - he, ee - offset2) &&
        callback3(le - input.z - he, te + ee) &&
        callback3(input.z - re - he, ee - te)
      );
    }
    const je = Ee(4.25, 7.63, 5.15, 11.36, Math.min(0.167, Me * 0.051));
    for (let { g: green, x0: le, z0: ae, x1: re, z1: ee, support: de } of cuts) {
      const fe = le >= 4.25 && re <= 5.15 && ae >= 7.63 && ee <= 11.36;
      const value2 = le === 4.73 && ae >= 5.24 && ee <= 6.72;
      const Be = fe ? je : Ee(le, ae, re, value2 ? 7.63 : ee);
      const Xe = xe || (offset ? se && !ue : (!de || de.visible) && !Be);
      if (green.visible !== Xe) {
        green.visible = Xe;
        oe = true;
      }
    }
    if (batchedCutMeshes.length) {
      const useBatch = xe;
      if (firstPersonBatch.visible !== useBatch) {
        firstPersonBatch.visible = useBatch;
        for (let mesh of batchedCutMeshes) mesh.visible = !useBatch;
      }
    }
    return oe;
  }
  function host(input: number, input2: number, input3: number) {
    let se = 0.14;
    let ue;
    for (let xe of cuts) {
      const offset = input - 0.05 * Math.sin(input3);
      const oe = input2 - 0.05 * Math.cos(input3);
      const distance = Math.hypot(
        Math.max(0, xe.x0 - offset, offset - xe.x1),
        Math.max(0, xe.z0 - oe, oe - xe.z1),
      );
      if (distance < se) {
        ue = xe.g;
        se = distance;
      }
    }
    return ue;
  }
  return {
    base: parent2,
    plates: oakAndTileGroup,
    canopy: parent4,
    permanent: parent3,
    wall: material,
    glazing,
    cuts,
    section: callback,
    mirror,
    mirrorPier: cut.g,
    mirrors,
    update,
    footings: cutEdgesGroup,
    firstPersonBatch,
    bakeFirstPersonBatch,
    host,
    support,
  };
}
function sink(parent: any, material: any): void {
  const value = closedPath(new Shape(), roundedRectPoints(2.691, 0.916, 0.009, 1.3485, 0.41));
  value.holes.push(
    closedPath(new Path(), roundedRectPoints(0.613 + 0.006, 0.424 + 0.006, 0.055, 1.277, 0.319).reverse()),
  );
  const geometry = new ExtrudeGeometry(value, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geometry.rotateX(-PI / 2);
  addMesh(parent, geometry, material, 0, 0.894, 0);
  const material2 = cachedMaterial("Undermount steel", {
    map: grainTexture("Brushed grain", true),
    color: "#d7d5ce",
    roughness: 0.243,
    metalness: 0.836,
    side: DoubleSide,
  });
  const entries: Array<Array<[number, number, number]>> = [];
  const entries2: number[] = [];
  const entries3: number[] = [];
  const entries4: number[] = [];
  function callback(entries5: Array<[number, number]>): void {
    for (let [entries52, entries53] of entries5) {
      const value2 = roundedRectPoints(
        0.613 + entries52 * 2,
        0.424 + entries52 * 2,
        0.055 + entries52,
        1.277,
        -0.319,
      ).reverse();
      value2.push([value2[0][0], value2[0][1]]);
      entries.push(value2.map(([input, input2]): [number, number, number] => [input, entries53, input2]));
    }
  }
  callback([
    [0.011, 0.893],
    [0.002, 0.89],
    [0, 0.887],
    [-0.001, 0.881],
    [-0.006, 0.799],
    [-0.009, 0.785],
    [-0.013, 0.776],
    [-0.02, 0.768],
    [-0.028, 0.764],
    [-0.04, 0.762],
    [-0.05, 0.7619],
  ]);
  const count = entries[0].length;
  for (let [component, component2] of entries.entries())
    for (let [component3, component4] of component2.entries()) {
      entries2.push(...component4);
      entries3.push(component3 / (count - 1), component4[1] * 2.6);
      if (component3 && component) {
        const offset = component3 + count * component;
        entries4.push(offset - count - 1, offset - count, offset, offset - count - 1, offset, offset - 1);
      }
    }
  const geometry2 = new BufferGeometry();
  geometry2.setIndex(entries4);
  geometry2.setAttribute("position", new Float32BufferAttribute(entries2, 3));
  geometry2.setAttribute("uv", new Float32BufferAttribute(entries3, 2));
  geometry2.computeVertexNormals();
  addMesh(parent, geometry2, material2);
  addBox(parent, material2, 1.277, 0.754, -0.319, 0.613 - 0.094, 0.016, 0.424 - 0.094, 0.004);
  const parent2 = addGroup(parent, 1.277 - 0.063, 0.762, -0.319 - 0.009);
  addVessel(parent2, polishedNickel(), 0, 0.0014, 0, 0.054, 0.0026, 6e-4);
  addCylinder(parent2, darkMetal(), 0, 0.0029, 0, 0.039, 0.001);
  addDisc(parent2, material2, 0, 0.003, 0, 0.038, 0.0024, 48);
  addVessel(parent2, material2, 0, 0.0034, 0, 0.022, 0.001);
  for (let index = 0; index < 14; index++) {
    const group = addGroup(parent2, 0, 0, 0, (index * PI) / 7);
    addBox(group, material2, 0, 0.004, 0.029, 0.003, 0.001, 0.017);
  }
  faucet(parent, 1.277, 0.933, -0.319 - 0.424 * 0.5 - 0.082);
  const parent3 = addGroup(parent, 1.277 - 0.166, 0.933, -0.319 - 0.424 * 0.5 - 0.087, -0.218);
  const material3 = matteMaterial("#fbfbf7", 0.238);
  addBox(parent3, material3, 0, 0.058, 0, 0.063, 0.114, 0.066, 0.006, 3);
  addCylinder(parent3, polishedNickel(), 0, 0.121, 0, 0.016, 0.016);
  addCylinder(parent3, polishedNickel(), 0, 0.139, 0, 0.005, 0.024);
  addBox(parent3, polishedNickel(), 0, 0.149, 0.011, 0.023, 0.008, 0.048, 0.003, 2);
  contactShadow(parent, 1.277 - 0.166, -0.319 - 0.424 * 0.5 - 0.087, 0.113, 0.109, 0.934, 0.23, 3, 0.26);
}
function faucet(parent: any, x: number, y: number, z: number): void {
  const parent2 = addGroup(parent, x, y, z);
  const material = polishedNickel();
  const material2 = brushedAppliance();
  const material3 = matteMaterial("#5b615e", 0.27, 0.74);
  addLathe(
    parent2,
    material,
    0,
    0,
    0,
    [
      [0, 0],
      [0.027, 0],
      [0.028, 0.005],
      [0.027, 0.009],
      [0.02, 0.011],
      [0.019, 0.076],
      [0.018, 0.083],
      [0.017, 0.085],
      [0.017, 0.088],
      [0.014, 0.092],
      [0.014, 0.232],
    ],
    44,
  );
  const amount = 0.296;
  const amount2 = 0.064;
  const z2 = 0.24;
  const points: Array<[number, number, number]> = [[0, 0.19, 0]];
  for (let index = 0; index < 13; index++) {
    const offset = (PI * index) / 24;
    points.push([0, amount - amount2 + amount2 * Math.sin(offset), amount2 * (1 - Math.cos(offset))]);
  }
  for (let index = 0; index < 13; index++) {
    const offset = (PI * index) / 24;
    points.push([
      0,
      amount - amount2 + amount2 * Math.cos(offset),
      z2 - amount2 + amount2 * Math.sin(offset),
    ]);
  }
  points.push([0, 0.212, z2]);
  addTube(parent2, material, points, 0.014, false, 58, 20);
  addLathe(
    parent2,
    material,
    0,
    0.19,
    z2,
    [
      [0, 0],
      [0.017, 0],
      [0.019, 0.003],
      [0.018, 0.027],
      [0.014, 0.03],
      [0.014, 0.04],
    ],
    36,
  );
  addCylinder(parent2, material3, 0, 0.188, z2, 0.014, 0.003);
  addDisc(parent2, material, 0, 0.189, z2, 0.014, 0.0014);
  addRod(parent2, material, [0, 0.047, 0], [0.045, 0.047, 0], 0.018, 0.018, 24);
  addRod(parent2, material3, [0.045, 0.047, 0], [0.046, 0.047, 0], 0.016, 0.016, 24);
  addRod(parent2, material, [0.046, 0.047, 0], [0.064, 0.047, 0], 0.019, 0.018, 24);
  addRod(parent2, material, [0.055, 0.054, 0], [0.055, 0.142, 0.032], 0.0054, 0.0047, 14);
  addEllipsoid(parent2, material, 0.055, 0.142, 0.032, 0.0048, 0.0048, 0.0048, 14);
  addEllipsoid(parent2, material3, 0.064, 0.047, 0, 0.002, 0.006, 0.006, 16);
  for (let side of [0.012, 0.085, 0.224])
    addDisc(parent2, material2, 0, side, 0, side < 0.02 ? 0.02 : side < 0.09 ? 0.017 : 0.014, 93e-5, 42);
}
function rangeDisplay(parent: any, x: number, y: number, z: number): void {
  const texture = cachedTexture("Oven clock", () =>
    paintTexture(512, 242, (context, width, height) => {
      context.fillStyle = "#171a1b";
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "#b6b7b7";
      context.fillStyle = "#d1d4d5";
      context.font = "14px Helvetica, Arial";
      context.textAlign = "center";
      for (let value of [-1, 1])
        for (let index = 0; index < 3; index++)
          for (let index2 = 0; index2 < 3; index2++) {
            const x2 = width * 0.5 + value * (127 + 47 * index);
            const y2 = 49 + index2 * 56;
            context.beginPath();
            context.arc(x2, y2, 14, 0, tau);
            context.stroke();
            context.fillText(String(index + 1 + index2 * 3), x2, y2 + 5);
          }
      context.fillStyle = "#c4d1e3";
      context.font = "39px monospace";
      context.fillText("9:48", width / 2, 97);
      context.fillStyle = "#bbbcbb";
      context.fillRect(width / 2 - 52, 148, 104, 2);
    }),
  );
  addPlane(
    parent,
    cachedMaterial("Range display", { map: texture, roughness: 0.258 }),
    x,
    y,
    z,
    0.218,
    0.103,
  );
  for (let x2 of [-0.321, -0.196, 0.196, 0.321]) {
    const group = addGroup(parent, x2, y, 0.162);
    const disc = addDisc(group, polishedNickel(), 0, 0, -0.046, 0.044, 0.0035, 44);
    disc.rotation.x = 0;
    for (let index = -5; index <= 5; index++) {
      const offset = (index * PI) / 7;
      const box = addBox(
        group,
        darkMetal(),
        0.037 * Math.sin(offset),
        0.037 * Math.cos(offset),
        -0.002,
        9e-4,
        0.004,
        0.002,
      );
      box.rotation.z = -offset;
    }
  }
}
function hobKettle(parent: any): void {
  const parent2 = addGroup(parent, 0.174, 0.976, -0.152, -0.066);
  const material = polishedNickel();
  const material2 = brushedAppliance();
  const material3 = darkMetal();
  addLathe(
    parent2,
    material,
    0,
    0,
    0,
    [
      [0, 0],
      [0.09, 0],
      [0.096, 0.003],
      [0.101, 0.009],
      [0.102, 0.017],
      [0.102, 0.021],
      [0.094, 0.04],
      [0.069, 0.103],
      [0.065, 0.117],
      [0.061, 0.124],
      [0.052, 0.126],
      [0, 0.126],
    ],
    64,
  );
  addDisc(parent2, material2, 0, 0.009, 0, 0.101, 0.0022, 52);
  addDisc(parent2, material2, 0, 0.124, 0, 0.057, 0.0028, 48);
  addLathe(
    parent2,
    material2,
    0,
    0.125,
    0,
    [
      [0, 0],
      [0.055, 0],
      [0.049, 0.006],
      [0.024, 0.013],
      [0.014, 0.015],
      [0.014, 0.022],
      [0, 0.022],
    ],
    48,
  );
  addEllipsoid(parent2, material3, 0, 0.154, 0, 0.016, 0.017, 0.016, 20);
  const material4 = matteMaterial("#345771", 0.53);
  addTube(
    parent2,
    material2,
    [
      [-0.067, 0.104, 0],
      [-0.076, 0.151, 0],
      [-0.07, 0.201, 0],
      [0, 0.242, 0],
      [0.075, 0.193, 0],
      [0.074, 0.13, 0],
      [0.067, 0.107, 0],
    ],
    0.0058,
    false,
    46,
    12,
  );
  addTube(
    parent2,
    material4,
    [
      [-0.074, 0.161, 0],
      [-0.07, 0.202, 0],
      [-0.047, 0.23, 0],
      [0, 0.242, 0],
      [0.051, 0.228, 0],
      [0.075, 0.193, 0],
      [0.076, 0.164, 0],
    ],
    0.012,
    false,
    42,
    14,
  );
  for (let value of [-0.068, 0.068])
    addRod(parent2, material, [value, 0.114, -0.012], [value, 0.114, 0.012], 0.008, 0.008, 12);
  addRod(parent2, material, [-0.079, 0.038, 0], [-0.133, 0.123, 0], 0.031, 0.0175, 30);
  addRod(parent2, material2, [-0.131, 0.121, 0], [-0.137, 0.131, 0], 0.021, 0.021, 26);
  addRod(parent2, material3, [-0.137, 0.131, 0], [-0.138, 0.132, 0], 0.014, 0.014, 24);
  addRod(parent2, material3, [-0.117, 0.129, 0], [-0.112, 0.159, 0], 0.0045);
  addEllipsoid(parent2, matteMaterial("#6a2e22"), -0.111, 0.159, 0, 0.01, 0.009, 0.014, 12);
  const parent3 = addGroup(parent, 0.316, 0.954, -0.144);
  addLathe(
    parent3,
    matteMaterial("#506f8d", 0.34),
    0,
    0,
    0,
    [
      [0, 0],
      [0.042, 0],
      [0.047, 0.014],
      [0.042, 0.032],
      [0.008, 0.077],
      [0, 0.079],
    ],
    32,
  );
  addDisc(parent3, material2, 0, 0.028, 0, 0.044, 0.0035);
  addEllipsoid(parent3, material3, 0, 0.082, 0, 0.011, 0.013, 0.011, 12);
  for (let index = 0; index < 28; index++) {
    const group = addGroup(parent3, 0, 0, 0, (index * tau) / 28);
    addBox(group, material3, 0, 0.017, 0.046, 0.0016, index % 4 ? 0.007 : 0.011, 0.001);
  }
}
const defaultCameraAngle = -0.563;
const defaultCameraTilt = 1.056;
function buildCutawayFinish(scene: any, shell: any) {
  const cutawayFinishGroup = addGroup(scene, 0, 0, 0, 0, "Cutaway finish");
  const parent = addGroup(cutawayFinishGroup, 0, 0, 0, 0, "Island return");
  const overheadCabinetGroup = addGroup(cutawayFinishGroup, 0, 0, 0, 0, "Overhead cabinet");
  const material = new MeshStandardMaterial({ color: "#f6f4ee", roughness: 0.43 });
  material.name = "Section end";
  const counterHeightPierGroup = addGroup(parent, 0, 0, 0, 0, "Counter-height pier");
  addBox(counterHeightPierGroup, shell.wall, 2.855, 0.558, 8.303, 0.77, 0.676, 0.326);
  addBox(counterHeightPierGroup, quartzWorktop(), 2.775, 0.912, 8.287, 0.922, 0.042, 0.342, 0.003);
  addBox(overheadCabinetGroup, material, 4.572, 2.326, 8.581, 0.358, 0.605, 0.802, 0.004);
  addBox(parent, material, 2.789, 0.49, 8.442, 0.878, 0.804, 0.032, 0.004);
  addBox(parent, material, 2.36, 0.809, 9.72, 0.026, 0.169, 2.672, 0.005);
  addBox(parent, material, 2.775, 0.808, 8.461, 0.848, 0.156, 0.164, 0.005);
  addBox(parent, material, 3.211, 0.501, 8.461, 0.032, 0.782, 0.061, 0.004);
  addBox(parent, material, 2.426, 0.048, 8.514, 0.128, 0.095, 0.135, 0.003);
  cutawayFinishGroup.traverse((node) => (node.castShadow = false));
  cutawayFinishGroup.visible = false;
  cutawayFinishGroup.userData.sync = (visible: boolean, visible2: boolean) => {
    cutawayFinishGroup.visible = visible;
    parent.visible = !shell.mirrorPier.visible;
    counterHeightPierGroup.visible = visible2;
    overheadCabinetGroup.visible = visible2 && shell.appliances.visible;
  };
  return cutawayFinishGroup;
}
function buildPlanSection(scene: any, shell: any) {
  const planSectionGroup = addGroup(scene, 0, 0, 0, 0, "Plan section");
  const lowWallsGroup = addGroup(planSectionGroup, 0, 0, 0, 0, "Low walls");
  const wallTopsGroup = addGroup(planSectionGroup, 0, 0, 0, 0, "Wall tops");
  const amount = 0.231;
  const amount2 = 0.744;
  const material = new MeshBasicMaterial({ color: "#e6dfd4" });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 trimPoint;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    trimPoint=(modelMatrix*vec4(position,1.)).xyz;
   `,
      );
    shader.fragmentShader =
      `varying vec3 trimPoint;
` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    float top=.846+.153*smoothstep(-8.,10.,trimPoint.z-trimPoint.x);
    float grain=fract(529.177*fract(dot(floor(trimPoint.xz*173.),vec2(.0671,.0058))));
    outgoingLight*=top+.015*(grain-.5);
    #include <opaque_fragment>
   `,
      );
  };
  const material2 = new MeshStandardMaterial({ color: "#cfbfaa", roughness: 0.84 });
  function callback(
    parent: any,
    [input, input2, input3, input4]: [number, number, number, number, ...any[]],
    input5: number,
  ): void {
    const box = addBox(
      parent,
      material,
      (input + input3) * 0.5,
      input5 + 0.003,
      (input2 + input4) * 0.5,
      input3 - input + 0.001,
      0.006,
      input4 - input2 + 0.001,
    );
    box.castShadow = false;
  }
  const allRects: Array<[number, number, number, number, ...any[]]> = [
    ...wallRects,
    ...windowRects,
    ...fittedStorage,
  ];
  for (let [component, component2] of allRects.entries()) {
    const [component22, component23, component24, component25] = component2;
    const offset = component >= wallRects.length + windowRects.length;
    const x2 = (component22 + component24) * 0.5;
    const z = (component23 + component25) * 0.5;
    addBox(
      lowWallsGroup,
      offset ? material2 : shell.wall,
      x2,
      (amount2 + amount) / 2,
      z,
      component24 - component22,
      amount2 - amount,
      component25 - component23,
    );
    callback(lowWallsGroup, component2, amount2);
    callback(wallTopsGroup, component2, wallHeight);
  }
  for (let [doorway, doorway2, doorway3, doorway4] of doorways)
    callback(
      wallTopsGroup,
      doorway === "x"
        ? [doorway2 - 0.061, doorway3, doorway2 + 0.061, doorway4]
        : [doorway3, doorway2 - 0.061, doorway4, doorway2 + 0.061],
      wallHeight,
    );
  callback(wallTopsGroup, [10.42, 1.799, 10.56, 2.768], wallHeight);
  addBox(lowWallsGroup, shell.wall, 10.49, (amount2 + amount) / 2, 2.266, 0.14, amount2 - amount, 0.932);
  callback(lowWallsGroup, [10.42, 1.8, 10.56, 2.732], amount2);
  addBox(wallTopsGroup, shell.wall, 4.655, 2.324, 8.581, 0.532, 0.613, 0.804);
  callback(wallTopsGroup, [4.285, 8.176, 4.936, 8.984], 2.631);
  mergeStatics(wallTopsGroup);
  mergeStatics(lowWallsGroup);
  planSectionGroup.userData.sync = (visible: boolean) => {
    lowWallsGroup.visible = visible;
    wallTopsGroup.visible = !visible;
  };
  const texture = paintTexture(
    1024,
    1024,
    (context, width) => {
      const offset = width / 17;
      const value = new Path2D();
      for (let [component, component2, component3, component4] of [
        ...floorAreas,
        ...wallRects,
        ...windowRects,
      ])
        value.rect(
          (component + 3.38) * offset,
          (component2 + 2.79) * offset,
          (component3 - component) * offset,
          (component4 - component2) * offset,
        );
      for (let [component, component2, component3, component4] of [
        [0.28, -0.17, 0.86, 0.33],
        [0.11, -0.057, 0.36, 0.234],
        [0.035, -0.017, 0.104, 0.247],
      ]) {
        context.fillStyle = "#35342c";
        context.shadowBlur = component3 * offset;
        context.shadowOffsetX = component * offset;
        context.shadowOffsetY = component2 * offset;
        context.shadowColor = "rgba(50,43,30," + component4 + ")";
        context.fill(value);
      }
    },
    false,
  );
  const mesh = addMesh(
    planSectionGroup,
    new PlaneGeometry(17, 17),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    5.12,
    -0.169,
    5.71,
    false,
  );
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.userData.effect = true;
  return planSectionGroup;
}
const planOutline = [
  [-0.26, -0.14],
  [4.19, -0.14],
  [10.56, 0.34],
  [10.56, 2.89],
  [8.32, 11.57],
  [-0.26, 11.57],
];
function fitPlanCamera(viewer: any, camera: any): void {
  const sinAngle = Math.sin(viewer.angle);
  const cosAngle = Math.cos(viewer.angle);
  const sinAngle2 = Math.sin(viewer.elevation);
  const cosAngle2 = Math.cos(viewer.elevation);
  const offset = viewer.viewportWidth / viewer.viewportHeight;
  const matches =
    matchMedia(
      "(min-width:635px) and (max-width:1000px) and (min-height:318px) and (max-height:510px) and (min-aspect-ratio:157/100)",
    ).matches && viewer.viewportWidth >= innerWidth - 1;
  const value = matches
    ? 1.096
    : viewer.viewportHeight < 420
      ? 1.81
      : viewer.viewportHeight < 610
        ? 1.52
        : viewer.viewportHeight < 780
          ? 1.354
          : viewer.viewportHeight < 910
            ? 1.287
            : 1.237;
  let offset2 = 1 / 0;
  let offset3 = -1 / 0;
  let offset4 = 1 / 0;
  let offset5 = -1 / 0;
  for (let [planOutline2, planOutline3] of planOutline) {
    const offset8 = cosAngle * (planOutline2 - 5.12) - sinAngle * (planOutline3 - 5.71);
    const offset9 = -sinAngle2 * (sinAngle * (planOutline2 - 5.12) + cosAngle * (planOutline3 - 5.71));
    offset2 = Math.min(offset2, offset8);
    offset3 = Math.max(offset3, offset8);
    offset4 = Math.min(offset4, offset9 - 0.166 * cosAngle2);
    offset5 = Math.max(offset5, offset9 + wallHeight * cosAngle2);
  }
  const mapScale = viewer.mapScale;
  const value2 = matches
    ? viewer.viewportWidth / (viewer.viewportWidth - 258)
    : viewer.viewportWidth < 480
      ? 1.13
      : 1.092;
  const mapHeight = Math.max((offset5 - offset4) * value, ((offset3 - offset2) * value2) / offset) / mapScale;
  const offset6 = (offset2 + offset3) * 0.5 - ((matches ? 22 : 0) * mapHeight) / viewer.viewportHeight;
  const offset7 = (offset5 + offset4) * 0.5 - mapHeight * (matches ? 0.002 : 0.038);
  camera.left = offset6 - offset * mapHeight * 0.5;
  camera.right = offset6 + offset * mapHeight * 0.5;
  camera.top = offset7 + mapHeight * 0.5;
  camera.bottom = offset7 - mapHeight * 0.5;
  viewer.mapHeight = mapHeight;
  camera.up.set(0, 1, 0);
  camera.position.set(
    viewer.planX + 24 * sinAngle * cosAngle2,
    24 * sinAngle2,
    viewer.planZ + 24 * cosAngle * cosAngle2,
  );
  camera.lookAt(viewer.planX, 0, viewer.planZ);
}

export {
  buildResidence,
  sink,
  rangeDisplay,
  hobKettle,
  defaultCameraAngle,
  defaultCameraTilt,
  buildCutawayFinish,
  buildPlanSection,
  fitPlanCamera,
};
