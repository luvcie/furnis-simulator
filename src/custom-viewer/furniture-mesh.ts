import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { furnitureCatalog } from "../design/catalog.ts";
import { finishPalettes } from "../design/finishes.ts";
import { furnitureSurface } from "../maps/belongings.ts";
import type { MapFurnitureItem } from "../maps/schema.ts";
import type { ApartmentModels } from "./detailed-models.ts";
import { addBelongings } from "./belonging-mesh.ts";

export interface BuiltFurniture {
  group: Group;
  width: number;
  depth: number;
  height: number;
  dispose: () => void;
}

/** Build a clean, lightweight procedural 3D mesh for any catalog item or custom-dimension piece. */
export function buildCustomFurnitureMesh(item: MapFurnitureItem, paletteId: string, models?: ApartmentModels): BuiltFurniture {
  const palette = finishPalettes[paletteId] ?? finishPalettes.pearl;
  const catalogDef = furnitureCatalog[item.kind];

  const scale = item.scale ?? 1;
  const surface = furnitureSurface(item);
  const measuredDesk = item.kind === "desk";
  const w = (item.width ?? catalogDef?.w ?? (measuredDesk ? 1.4 : 1.2)) * scale;
  const d = (item.depth ?? catalogDef?.d ?? (measuredDesk ? 0.7 : 0.8)) * scale;
  const form = measuredDesk ? "desk" : catalogDef?.form ?? "custom";
  const h = (item.height ?? (measuredDesk ? 0.75 : defaultHeightForForm(form))) * scale;
  let surfaceY = h;

  const group = new Group();
  group.position.set(item.x, item.y ?? 0, item.z);
  group.rotation.y = item.angle;
  group.userData.furnitureId = item.id;

  const geos: { dispose: () => void }[] = [];
  const mats: { dispose: () => void }[] = [];

  const mainColor = item.color ?? defaultColorForForm(form, palette);
  const mainMat = new MeshStandardMaterial({ color: new Color(mainColor), roughness: 0.78 });
  const woodMat = new MeshStandardMaterial({ color: new Color(palette.wood), roughness: 0.52 });
  const accentMat = new MeshStandardMaterial({ color: new Color(palette.accent), roughness: 0.82 });
  const ivoryMat = new MeshStandardMaterial({ color: new Color(palette.ivory), roughness: 0.85 });
  const brassMat = new MeshStandardMaterial({ color: new Color("#c59c64"), roughness: 0.32, metalness: 0.78 });
  const stoneMat = new MeshStandardMaterial({ color: new Color("#eeebe4"), roughness: 0.3 });
  const leafMat = new MeshStandardMaterial({ color: new Color("#4f7145"), roughness: 0.65 });
  const bulbMat = new MeshStandardMaterial({
    color: "#fffdf6",
    emissive: "#ffe4b5",
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  mats.push(mainMat, woodMat, accentMat, ivoryMat, brassMat, stoneMat, leafMat, bulbMat);

  function box(
    mat: MeshStandardMaterial,
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
  ) {
    const geo = new BoxGeometry(bw, bh, bd);
    geos.push(geo);
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = form !== "rug";
    mesh.receiveShadow = true;
    mesh.userData.furnitureId = item.id;
    group.add(mesh);
    return mesh;
  }

  function cyl(
    mat: MeshStandardMaterial,
    rt: number,
    rb: number,
    ch: number,
    x: number,
    y: number,
    z: number,
    segs = 24,
  ) {
    const geo = new CylinderGeometry(rt, rb, ch, segs);
    geos.push(geo);
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.furnitureId = item.id;
    group.add(mesh);
    return mesh;
  }

  // Only measured desks and custom pieces accept GLBs. Both use the measured height as their top.
  const model = item.modelId && models?.instantiate(item, { width: w, depth: d, height: h }, item.id);
  if (model) {
    group.add(model);
  } else if (form === "sofa") {
    const legH = 0.12;
    const seatH = 0.3;
    const armW = 0.16;
    surfaceY = legH + seatH;
    // Legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(woodMat, 0.025, 0.018, legH, sx * (w * 0.5 - 0.12), legH * 0.5, sz * (d * 0.5 - 0.1), 10);
      }
    }
    // Base + seat cushions
    box(mainMat, w, seatH, d, 0, legH + seatH * 0.5, 0);
    // Backrest
    box(mainMat, w, 0.44, 0.22, 0, legH + seatH + 0.16, -d * 0.5 + 0.11);
    // Armrests
    box(mainMat, armW, 0.26, d - 0.04, -w * 0.5 + armW * 0.5, legH + seatH + 0.1, 0);
    box(mainMat, armW, 0.26, d - 0.04, w * 0.5 - armW * 0.5, legH + seatH + 0.1, 0);
    // Accent throw pillows
    box(accentMat, 0.38, 0.34, 0.14, -w * 0.3, legH + seatH + 0.17, -d * 0.22).rotation.z = 0.14;
    box(ivoryMat, 0.36, 0.32, 0.14, w * 0.3, legH + seatH + 0.16, -d * 0.22).rotation.z = -0.12;
  } else if (form === "armchair") {
    const legH = 0.16;
    surfaceY = legH + 0.22;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(brassMat, 0.015, 0.012, legH, sx * (w * 0.38), legH * 0.5, sz * (d * 0.38), 10);
      }
    }
    box(mainMat, w * 0.92, 0.22, d * 0.88, 0, legH + 0.11, 0);
    box(mainMat, w * 0.88, 0.44, 0.16, 0, legH + 0.4, -d * 0.34);
    box(woodMat, 0.06, 0.24, d * 0.78, -w * 0.44, legH + 0.24, 0);
    box(woodMat, 0.06, 0.24, d * 0.78, w * 0.44, legH + 0.24, 0);
  } else if (form === "coffee") {
    surfaceY = item.kind === "drum" ? 0.4 : 0.405;
    if (item.kind === "drum") {
      cyl(brassMat, w * 0.48, w * 0.48, 0.36, 0, 0.18, 0, 32);
      cyl(stoneMat, w * 0.5, w * 0.5, 0.04, 0, 0.38, 0, 32);
    } else {
      box(stoneMat, w, 0.05, d, 0, 0.38, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cyl(woodMat, 0.028, 0.022, 0.36, sx * (w * 0.42), 0.18, sz * (d * 0.38), 10);
        }
      }
    }
  } else if (form === "bed") {
    surfaceY = 0.53;
    // Frame + mattress + headboard + pillows + duvet
    box(woodMat, w, 0.24, d, 0, 0.14, 0);
    box(ivoryMat, w - 0.06, 0.24, d - 0.08, 0, 0.36, 0.02);
    box(mainMat, w + 0.06, 0.98, 0.12, 0, 0.54, -d * 0.5 + 0.06);
    box(accentMat, w - 0.04, 0.08, d * 0.62, 0, 0.49, d * 0.16);
    box(ivoryMat, w * 0.38, 0.16, 0.42, -w * 0.24, 0.54, -d * 0.32);
    box(ivoryMat, w * 0.38, 0.16, 0.42, w * 0.24, 0.54, -d * 0.32);
  } else if (form === "dining") {
    const tableH = 0.75;
    surfaceY = tableH + (surface.round ? 0.02 : 0.0225);
    if (surface.round) {
      const r = surface.width / 2;
      cyl(stoneMat, r, r, 0.04, 0, tableH, 0, 32);
      cyl(ivoryMat, 0.07, 0.24, tableH - 0.02, 0, (tableH - 0.02) * 0.5, 0, 20);
    } else {
      box(woodMat, surface.width, 0.045, surface.depth, 0, tableH, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box(woodMat, 0.055, tableH - 0.02, 0.055, sx * (w * 0.3), (tableH - 0.02) * 0.5, sz * (d * 0.36));
        }
      }
    }
    // Chairs around table
    for (const sz of [-1, 1]) {
      const cz = sz * (d * 0.36);
      box(mainMat, 0.44, 0.06, 0.44, 0, 0.45, cz);
      box(mainMat, 0.44, 0.42, 0.06, 0, 0.68, cz + sz * 0.2);
      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.18, 0.18]) {
          cyl(woodMat, 0.016, 0.014, 0.44, lx, 0.22, cz + lz, 8);
        }
      }
    }
  } else if (form === "desk") {
    surfaceY = measuredDesk ? h : 0.7725;
    const thickness = Math.min(0.045, surfaceY * 0.2, w * 0.1, surface.depth * 0.1);
    const legs = surfaceY - thickness;
    const deskMaterial = item.color ? mainMat : woodMat;
    box(deskMaterial, w, thickness, surface.depth, 0, legs + thickness / 2, surface.offsetZ);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(deskMaterial, thickness, legs, thickness, sx * w * 0.45, legs / 2, surface.offsetZ + sz * surface.depth * 0.4);
      }
    }
    if (!measuredDesk) {
      box(mainMat, 0.46, 0.06, 0.46, 0, 0.46, d * 0.24);
      box(mainMat, 0.46, 0.38, 0.06, 0, 0.66, d * 0.44);
      cyl(brassMat, 0.025, 0.025, 0.44, 0, 0.22, d * 0.24, 12);
      cyl(brassMat, 0.24, 0.24, 0.025, 0, 0.015, d * 0.24, 16);
    }
  } else if (form === "cabinet") {
    const legH = 0.14;
    const bodyH = Math.max(0.4, h - legH);
    surfaceY = legH + bodyH;
    box(woodMat, w, bodyH, d, 0, legH + bodyH * 0.5, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(brassMat, 0.018, 0.014, legH, sx * (w * 0.44), legH * 0.5, sz * (d * 0.38), 8);
      }
    }
  } else if (form === "side") {
    surfaceY = 0.5625;
    box(woodMat, w, 0.52, d, 0, 0.28, 0);
    box(stoneMat, w + 0.01, 0.025, d + 0.01, 0, 0.55, 0);
  } else if (form === "rug") {
    surfaceY = 0.012;
    box(mainMat, w, 0.012, d, 0, 0.006, 0);
  } else if (form === "lighting") {
    cyl(brassMat, 0.14, 0.15, 0.025, 0, 0.013, 0, 20);
    cyl(brassMat, 0.014, 0.014, 1.48, 0, 0.75, 0, 12);
    const bulbGeo = new SphereGeometry(0.14, 18, 14);
    geos.push(bulbGeo);
    const bulb = new Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 1.56, 0);
    bulb.userData.furnitureId = item.id;
    group.add(bulb);
  } else if (form === "green") {
    cyl(ivoryMat, 0.18, 0.14, 0.34, 0, 0.17, 0, 20);
    cyl(woodMat, 0.022, 0.03, 0.72, 0, 0.62, 0, 10);
    for (const [ox, oy, oz, r] of [
      [0, 1.08, 0, 0.24],
      [-0.14, 0.94, 0.1, 0.18],
      [0.14, 0.96, -0.08, 0.19],
      [0.04, 1.24, 0.05, 0.16],
    ]) {
      const sGeo = new SphereGeometry(r, 14, 12);
      geos.push(sGeo);
      const foliage = new Mesh(sGeo, leafMat);
      foliage.position.set(ox, oy, oz);
      foliage.castShadow = true;
      foliage.userData.furnitureId = item.id;
      group.add(foliage);
    }
  } else {
    // Custom-dimension furniture proxy (exact user W × D × H!)
    box(mainMat, w, h, d, 0, h * 0.5, 0);
  }

  const procedural = models && item.belongings?.some(entry => entry.modelId)
    ? item.belongings.filter(entry => {
        if (entry.location === "inside") return false;
        const detail = models.instantiate(entry, entry, item.id);
        if (!detail) return true;
        detail.position.set(entry.x, surfaceY, entry.z + surface.offsetZ);
        detail.rotation.y = entry.angle;
        group.add(detail);
        return false;
      })
    : item.belongings;
  const disposeBelongings = procedural?.length
    ? addBelongings(group, procedural, surfaceY, surface.offsetZ)
    : undefined;

  // Subtle ground contact shadow
  if (form !== "rug") {
    const shadowGeo = new PlaneGeometry(w + 0.12, d + 0.12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new MeshBasicMaterial({
      color: 0x1a1e1b,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    geos.push(shadowGeo);
    mats.push(shadowMat);
    const shadow = new Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.004;
    group.add(shadow);
  }

  return {
    group,
    width: w,
    depth: d,
    height: h,
    dispose() {
      disposeBelongings?.();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

function defaultHeightForForm(form: string): number {
  switch (form) {
    case "sofa":
      return 0.85;
    case "armchair":
      return 0.84;
    case "coffee":
      return 0.4;
    case "bed":
      return 1.05;
    case "dining":
    case "desk":
      return 0.76;
    case "cabinet":
      return 0.88;
    case "side":
      return 0.56;
    case "lighting":
      return 1.68;
    case "green":
      return 1.35;
    case "rug":
      return 0.02;
    default:
      return 0.8;
  }
}

function defaultColorForForm(form: string, palette: { main: string; seat: string; rug: string; accent: string }): string {
  switch (form) {
    case "sofa":
      return palette.main;
    case "armchair":
      return palette.seat;
    case "rug":
      return palette.rug;
    case "bed":
      return palette.main;
    case "custom":
      return palette.accent;
    default:
      return palette.main;
  }
}
