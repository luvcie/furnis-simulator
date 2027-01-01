import { expect, test } from "bun:test";
import { agentSnapshot } from "../inventory/suggestions.ts";
import { tetrahedronGlb } from "../models/glb-fixture.ts";
import { createStarterOneBedroom } from "../maps/storage.ts";
import { exportApartmentFile, importApartmentFile } from "./backup.ts";

const id = "abcd".repeat(8);

function furnishedMap() {
  const map = createStarterOneBedroom();
  map.furniture[0].photoIds = [id];
  map.furniture[0].belongings = [{
    id: "mug", kind: "mug", label: "My mug", color: "#665544",
    x: 0, z: 0, angle: 0, width: 0.1, depth: 0.1, height: 0.1,
    location: "top", photoIds: [id],
  }];
  return map;
}

test("plain backups omit personal photos at both levels and keep the original map intact", async () => {
  const map = furnishedMap();
  const file = await exportApartmentFile(map, false);
  expect(await file.text()).not.toContain("photoIds");
  expect(map.furniture[0].photoIds).toEqual([id]);
  expect(map.furniture[0].belongings![0].photoIds).toEqual([id]);
  const imported = await importApartmentFile(new File([file], "map.json"));
  expect(imported.id).not.toBe(map.id);
  expect(imported.furniture[0].belongings![0].label).toBe("My mug");
});

test("legacy import never links a local photo ID, even in an existing map", async () => {
  const map = furnishedMap();
  const imported = await importApartmentFile(new File([JSON.stringify(map)], "map.json"), map.id);
  expect(imported.id).toBe(map.id);
  expect(imported.furniture[0].photoIds).toBeUndefined();
  expect(imported.furniture[0].belongings![0].photoIds).toBeUndefined();
});

test("incomplete backups and remote or malformed image data fail before any storage access", async () => {
  for (const value of [undefined, "https://example.com/image.jpg", "data:image/jpeg;base64,xyz", "data:image/jpeg;base64,%%%%"]) {
    const input = JSON.stringify({ ...furnishedMap(), embeddedPhotos: { [id]: value } });
    await expect(importApartmentFile(new File([input], "bad.json"))).rejects.toThrow("missing or invalid photo");
  }
  await expect(importApartmentFile(new File(["{"], "bad.json"))).rejects.toThrow("JSON");
  await expect(importApartmentFile(new File(["{}"], "bad.json"))).rejects.toThrow("Furnis");
});

test("lightweight exports omit model links and legacy JSON cannot resolve browser-local models", async () => {
  const map = furnishedMap();
  const piece = map.furniture[0];
  piece.kind = "desk";
  piece.modelId = id;
  piece.belongings![0].modelId = id;
  const lightweight = await exportApartmentFile(map, false, false);
  expect(await lightweight.text()).not.toContain("modelId");
  expect(piece.belongings![0].modelId).toBe(id);
  const legacy = await importApartmentFile(new File([JSON.stringify(map)], "plan.json"), map.id);
  expect(legacy.furniture[0].modelId).toBeUndefined();
  expect(legacy.furniture[0].belongings![0].modelId).toBeUndefined();
});

test("incomplete or external model references fail before storage access", async () => {
  const map = furnishedMap();
  map.furniture[0].belongings![0].modelId = id;
  for (const value of [undefined, "https://example.com/model.glb", "data:model/gltf-binary;base64,xyz"]) {
    const json = JSON.stringify({ ...map, embeddedModels: { [id]: value } });
    await expect(importApartmentFile(new File([json], "invalid.json"))).rejects.toThrow("missing or invalid model");
  }
});

test("a single furniture reference cannot replace an apartment", async () => {
  const map = furnishedMap();
  const file = await exportApartmentFile(agentSnapshot(map.id, map.furniture[0]));
  await expect(importApartmentFile(new File([file], "furnis-reference.json"), map.id)).rejects.toThrow("photo reference");
});

test("backup imports validate GLB contents before storing furniture and belonging models", async () => {
  const map = furnishedMap();
  map.furniture[0].kind = "desk";
  const external = tetrahedronGlb(doc => Object.assign(doc, { images: [{ uri: "remote.png" }] }));
  for (const target of [map.furniture[0], map.furniture[0].belongings![0]]) {
    target.modelId = id;
    for (const bytes of [external.slice(0, 8), external]) {
      const url = "data:model/gltf-binary;base64," + btoa(String.fromCharCode(...new Uint8Array(bytes)));
      const json = JSON.stringify({ ...map, embeddedModels: { [id]: url } });
      await expect(importApartmentFile(new File([json], "invalid.json"))).rejects.toThrow(bytes === external ? /embedded/ : /GLB/);
    }
    delete target.modelId;
  }
});
