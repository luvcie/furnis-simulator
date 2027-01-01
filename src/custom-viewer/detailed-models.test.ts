import { expect, test } from "bun:test";
import { Box3, Group, InstancedMesh, Mesh, Vector3 } from "three";
import type { Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { tetrahedronGlb } from "../models/glb-fixture.ts";
import { ApartmentModels } from "./detailed-models.ts";
import { buildCustomFurnitureMesh } from "./furniture-mesh.ts";

const mug: Belonging = {
  id: "cup", kind: "mug", label: "Mug", color: "#977883", location: "top", modelId: "shared",
  width: 0.12, depth: 0.1, height: 0.15, x: -0.3, z: 0.1, angle: Math.PI / 2,
};
const desk: MapFurnitureItem = {
  kind: "desk", id: "table", x: 1, z: 2, angle: Math.PI / 2, modelId: "shared",
  width: 1.6, depth: 0.8, height: 0.7,
  belongings: [mug, { ...mug, id: "hidden", modelId: "unneeded", location: "inside" }],
};

test("a GLB can replace both proxies while sharing resources and preserving transforms", async () => {
  const library = new ApartmentModels();
  const reads: string[] = [];
  const ready: MapFurnitureItem[] = [];
  await library.load("map", [desk], piece => ready.push(piece), reason => { throw new Error(reason); },
    async (_, id) => {
      reads.push(id);
      return new Blob([tetrahedronGlb()]);
    });
  expect(reads).toEqual(["shared"]);
  expect(ready).toEqual([desk]);
  const built = buildCustomFurnitureMesh(desk, "pearl", library);
  const groups = built.group.children.filter(child => child instanceof Group);
  expect(groups).toHaveLength(2);
  expect(built.group.children).toHaveLength(3); // Desk, mug and ground shadow.
  built.group.updateMatrixWorld();
  const bounds = new Box3().setFromObject(groups[0], true);
  expect(bounds.getSize(new Vector3()).toArray()).toEqual([expect.closeTo(0.8), expect.closeTo(0.7), expect.closeTo(1.6)]);
  expect(bounds.min.y).toBeCloseTo(0);
  bounds.setFromObject(groups[1], true);
  expect(bounds.min.y).toBeCloseTo(0.7);
  expect(bounds.max.y).toBeCloseTo(0.85);
  expect(bounds.getCenter(new Vector3()).x).toBeCloseTo(1.1);
  expect(bounds.getCenter(new Vector3()).z).toBeCloseTo(2.3);
  const meshes = groups.map(group => group.getObjectByProperty("isMesh", true) as Mesh);
  expect(meshes[0].geometry).toBe(meshes[1].geometry);
  expect(meshes[1].userData.furnitureId).toBe("table");
  let disposed = 0;
  meshes[0].geometry.addEventListener("dispose", () => disposed++);
  built.dispose();
  for (const palette of ["linen", "pine", "pearl"]) {
    const rebuilt = buildCustomFurnitureMesh(desk, palette, library);
    const instances = rebuilt.group.children.filter(child => child instanceof Group);
    expect(instances).toHaveLength(2);
    for (const instance of instances) {
      const mesh = instance.getObjectByProperty("isMesh", true) as Mesh;
      expect(mesh.geometry).toBe(meshes[0].geometry);
      expect(mesh.material).toBe(meshes[0].material);
    }
    rebuilt.dispose();
  }
  expect(disposed).toBe(0);
  library.remove(desk, ["shared"]);
  library.dispose();
  expect(disposed).toBe(1);
});

test("a missing or invalid model falls back and closing during a read prevents any later rebuild", async () => {
  for (const file of [undefined, new Blob(["broken"])]) {
    const library = new ApartmentModels();
    const reasons: string[] = [];
    await library.load("map", [desk], () => { throw new Error("Unexpected rebuild"); },
      reason => reasons.push(reason), async () => file);
    expect(reasons).toHaveLength(1);
    const built = buildCustomFurnitureMesh(desk, "pearl", library);
    expect(built.group.children.some(mesh => mesh instanceof InstancedMesh)).toBeTrue();
    built.dispose();
    library.dispose();
  }
  const library = new ApartmentModels();
  let called = false;
  const notify = () => { called = true; };
  const load = library.load("map", [desk], notify, notify, async () => new Blob([tetrahedronGlb()]));
  library.dispose();
  await load;
  expect(called).toBeFalse();
});

test("disposing during the last belonging read suppresses a partially loaded piece", async () => {
  const library = new ApartmentModels();
  const piece = { ...desk, belongings: [{ ...mug, modelId: "other" }] };
  const events: string[] = [];
  await library.load("map", [piece], () => events.push("ready"), reason => events.push(reason),
    async (_, id) => {
      if (id === desk.modelId) return new Blob([tetrahedronGlb()]);
      library.dispose();
      throw new Error("Read interrupted");
    });
  expect(events).toEqual([]);
});

test("deleting an entry during a pending load neither loses a shared asset nor restores a removed piece", async () => {
  const library = new ApartmentModels();
  const second = { ...desk, id: "another", belongings: [] };
  const ready: MapFurnitureItem[] = [];
  let reads = 0;
  const load = library.load("map", [desk, second], piece => ready.push(piece),
    reason => { throw new Error(reason); }, async () => {
      reads++;
      return new Blob([tetrahedronGlb()]);
    });
  library.remove(desk, []);
  await load;
  expect(ready).toEqual([second]);
  expect(reads).toBe(1);
  library.dispose();
});

test("removing a loaded placement frees draw calls for a pending import", async () => {
  const library = new ApartmentModels();
  const pieces = ["first", "second", "third", "fourth"].map(id =>
    ({ ...desk, id, modelId: id === "fourth" ? id : "shared", belongings: [] }));
  const file = new Blob([tetrahedronGlb(doc => {
    doc.meshes[0].primitives = Array(64).fill(doc.meshes[0].primitives[0]);
  })]);
  const ready: string[] = [];
  const errors: string[] = [];
  await library.load("map", pieces, piece => ready.push(piece.id), reason => errors.push(reason), async (_, id) => {
    if (id === "fourth") library.remove(pieces[0], []);
    return file;
  });
  expect(errors).toEqual([]);
  expect(ready).toEqual(pieces.map(piece => piece.id));
  expect(library.instantiate(pieces[1], mug, "second")).toBeDefined();
  library.dispose();
});

test("only surface items render before and after a sibling's GLB loads", async () => {
  const piece = { ...desk, modelId: undefined, belongings: [
    mug,
    { ...mug, id: "stored", location: "inside" as const, modelId: undefined },
    { ...mug, id: "visible", kind: "box" as const, modelId: undefined },
  ] };
  const library = new ApartmentModels();
  const before = buildCustomFurnitureMesh(piece, "pearl", library);
  const count = (group: Group) => group.children.reduce((sum, child) =>
    sum + (child instanceof InstancedMesh ? child.count : 0), 0);
  expect(count(before.group)).toBe(4); // Three mug parts and one box.
  before.dispose();
  await library.load("map", [piece], () => {}, reason => { throw new Error(reason); },
    async () => new Blob([tetrahedronGlb()]));
  const after = buildCustomFurnitureMesh(piece, "pearl", library);
  expect(count(after.group)).toBe(1);
  expect(after.group.children.filter(child => child instanceof Group)).toHaveLength(1);
  expect(piece.belongings).toHaveLength(3);
  after.dispose();
  library.dispose();
});
