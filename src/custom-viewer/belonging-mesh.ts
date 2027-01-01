import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  type Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { Belonging } from "../maps/schema.ts";
import type { ApartmentModels } from "./detailed-models.ts";

// Unit shapes let unlike objects share a draw call, including their different colors.
const primitives = {
  box: () => new BoxGeometry(),
  cylinder: () => new CylinderGeometry(0.5, 0.5, 1, 16),
  leaf: () => new SphereGeometry(0.5, 8, 6),
  handle: () => new TorusGeometry(0.4, 0.1, 6, 12),
};

type Shape = keyof typeof primitives;

export function addBelongings(
  parent: Group,
  items: readonly Belonging[],
  surfaceY: number,
  offsetZ: number,
  models?: ApartmentModels,
) {
  const batches = new Map<Shape, { matrix: Matrix4; color: string }[]>();
  const pose = new Matrix4();
  const size = new Vector3();

  // Coordinates use each item's own width/depth and run from its base (0) to top (1).
  function part(shape: Shape, color: string, w: number, h: number, d: number, x: number, y: number, z: number) {
    const matrix = new Matrix4().makeScale(w, h, d).setPosition(x, y, z).premultiply(pose);
    let batch = batches.get(shape);
    if (!batch) batches.set(shape, (batch = []));
    batch.push({ matrix, color });
  }

  for (const item of items) {
    // Inside items stay in the inventory and never occupy the visible surface.
    if (item.location !== "top") continue;
    const z = item.z + offsetZ;
    const detail = item.modelId && models?.instantiate(item, item, parent.userData.furnitureId);
    if (detail) {
      detail.position.set(item.x, surfaceY, z);
      detail.rotation.y = item.angle;
      parent.add(detail);
      continue;
    }
    pose.makeRotationY(item.angle)
      .scale(size.set(item.width, item.height, item.depth))
      .setPosition(item.x, surfaceY, z);

    const { color } = item;
    const dark = "#27323c";
    switch (item.kind) {
      case "book":
        part("box", color, 1, 0.1, 1, 0, 0.05, 0);
        part("box", color, 1, 0.1, 1, 0, 0.95, 0);
        part("box", color, 0.06, 0.8, 1, -0.47, 0.5, 0);
        part("box", "#f7edd6", 0.91, 0.8, 0.94, 0.015, 0.5, 0);
        break;
      case "mug":
        part("cylinder", color, 0.78, 0.99, 1, -0.11, 0.495, 0);
        part("cylinder", "#543829", 0.68, 0.01, 0.88, -0.11, 0.995, 0);
        part("handle", color, 0.39, 0.62, 0.5, 0.305, 0.52, 0);
        break;
      case "laptop":
        if (item.height < item.depth * 0.25) {
          // A measured, closed laptop.
          part("box", dark, 1, 0.55, 1, 0, 0.275, 0);
          part("box", color, 1, 0.45, 1, 0, 0.775, 0);
          break;
        }
        part("box", color, 1, 0.07, 1, 0, 0.035, 0);
        part("box", color, 1, 0.93, 0.04, 0, 0.535, -0.48);
        part("box", "#284666", 0.94, 0.84, 0.01, 0, 0.54, -0.455);
        part("box", dark, 0.88, 0.01, 0.48, 0, 0.075, -0.12);
        part("box", "#a4abad", 0.33, 0.01, 0.25, 0, 0.075, 0.3);
        break;
      case "keyboard":
        part("box", color, 1, 0.65, 1, 0, 0.325, 0);
        for (let row = 0; row < 4; row++) {
          part("box", dark, 0.94, 0.35, 0.17, 0, 0.825, -0.36 + row * 0.24);
        }
        break;
      case "phone":
        part("box", color, 1, 0.92, 1, 0, 0.46, 0);
        part("box", dark, 0.92, 0.08, 0.94, 0, 0.96, 0);
        break;
      case "bottle":
        part("cylinder", color, 1, 0.78, 1, 0, 0.39, 0);
        part("cylinder", color, 0.46, 0.12, 0.46, 0, 0.84, 0);
        part("cylinder", dark, 0.51, 0.1, 0.51, 0, 0.95, 0);
        break;
      case "plant":
        part("cylinder", color, 0.72, 0.43, 0.72, 0, 0.215, 0);
        part("leaf", "#537953", 0.62, 0.65, 0.75, 0, 0.675, -0.08);
        part("leaf", "#34573b", 0.55, 0.45, 0.72, 0.225, 0.59, 0.14);
        part("leaf", "#71955a", 0.5, 0.5, 0.6, -0.25, 0.61, 0.12);
        break;
      case "box":
        part("box", color, 1, 1, 1, 0, 0.5, 0);
        break;
    }
  }

  if (!batches.size) return;
  const material = new MeshStandardMaterial({ roughness: 0.72 });
  const meshes: InstancedMesh[] = [];
  const color = new Color();
  for (const [shape, parts] of batches) {
    const mesh = new InstancedMesh(primitives[shape](), material, parts.length);
    parts.forEach((part, index) => {
      mesh.setMatrixAt(index, part.matrix);
      mesh.setColorAt(index, color.set(part.color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.furnitureId = parent.userData.furnitureId;
    parent.add(mesh);
    meshes.push(mesh);
  }

  return () => {
    for (const mesh of meshes) {
      mesh.dispose();
      mesh.geometry.dispose();
    }
    material.dispose();
  };
}
