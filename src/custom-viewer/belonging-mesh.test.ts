import { expect, test } from "bun:test";
import { Box3, Color, Frustum, InstancedMesh, OrthographicCamera, Raycaster, Vector3 } from "three";
import { presets } from "../inventory/presets.ts";
import type { Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { buildCustomFurnitureMesh } from "./furniture-mesh.ts";

const desk: MapFurnitureItem = { kind: "desk", id: "desk", x: 0, z: 0, angle: 0 };

function belonging(kind: Belonging["kind"]): Belonging {
  return { ...presets[kind], kind, id: kind, x: 0, z: 0, angle: 0, location: "top" };
}

function build(piece: MapFurnitureItem, belongings: Belonging[]) {
  const built = buildCustomFurnitureMesh({ ...piece, belongings }, "pearl");
  const batches = built.group.children.filter(child => child instanceof InstancedMesh);
  return { ...built, batches };
}

test("all eight presets share four instanced batches regardless of item count", () => {
  const kinds = Object.keys(presets) as Belonging["kind"][];
  const items = Array.from({ length: 800 }, (_, i) => belonging(kinds[i % kinds.length]));
  const { batches, dispose } = build(desk, items);
  expect(batches).toHaveLength(4);
  expect(batches.reduce((count, batch) => count + batch.count, 0)).toBe(2700);
  let disposed = 0;
  for (const batch of batches) {
    expect(batch.userData.furnitureId).toBe(desk.id);
    expect(batch.instanceColor).not.toBeNull();
    batch.addEventListener("dispose", () => disposed++);
    batch.geometry.addEventListener("dispose", () => disposed++);
  }
  dispose();
  expect(disposed).toBe(8);
});

test("stored items are excluded and each visible model rests on the measured top", () => {
  const hidden = build(desk, [{ ...belonging("book"), location: "inside" }]);
  expect(hidden.batches).toHaveLength(0);
  hidden.dispose();

  for (const kind of Object.keys(presets) as Belonging["kind"][]) {
    const item = belonging(kind);
    const { batches, dispose } = build({ ...desk, height: 0.81 }, [item]);
    const bounds = new Box3();
    for (const batch of batches) bounds.expandByObject(batch);
    expect(bounds.min.y).toBeCloseTo(0.81, 5);
    expect(bounds.max.y).toBeCloseTo(0.81 + item.height, 5);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeCloseTo(item.width, 5);
    expect(size.z).toBeLessThanOrEqual(item.depth + 1e-6);
    dispose();
  }
});

test("desk and object rotations compose around the offset tabletop without scaling the object", () => {
  const piece = { ...desk, kind: "writing", x: 2, z: 4, angle: Math.PI / 2, scale: 1.5 };
  const box = { ...belonging("box"), x: 0.25, z: 0.1, angle: Math.PI / 2 };
  const { batches, group, dispose } = build(piece, [box]);
  group.updateMatrixWorld();
  const bounds = new Box3().setFromObject(batches[0]);
  const center = bounds.getCenter(new Vector3());
  expect(center.x).toBeCloseTo(2 + 0.1 - 0.986 * 1.5 * 0.18);
  expect(center.z).toBeCloseTo(4 - 0.25);
  expect(bounds.min.y).toBeCloseTo(0.7725);
  expect(bounds.getSize(new Vector3()).x).toBeCloseTo(box.width);
  const color = new Color();
  batches[0].getColorAt(0, color);
  expect(color.getHexString()).toBe(box.color.slice(1));
  dispose();
});

test("a distant instance stays visible and pickable with the desk origin outside the frustum", () => {
  const { batches: [batch], group, dispose } = build({ ...desk, width: 10 }, [{ ...belonging("box"), x: 4 }]);
  group.updateMatrixWorld();
  const camera = new OrthographicCamera(-0.4, 0.4, 0.4, -0.4, 0.1, 5);
  camera.position.set(4, 0.8, 2);
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  expect(frustum.containsPoint(new Vector3())).toBeFalse();
  expect(frustum.intersectsObject(batch)).toBeTrue();
  const ray = new Raycaster(new Vector3(4, 2, 0), new Vector3(0, -1, 0));
  expect(ray.intersectObject(batch).length).toBeGreaterThan(0);
  dispose();
});
