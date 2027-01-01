import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBlankMap } from "../src/maps/schema.ts";
import { addFromPreset } from "../src/inventory/presets.ts";
import { tetrahedronGlb } from "../src/models/glb-fixture.ts";
import { jpeg, oversizedJpeg } from "./jpeg-fixture.ts";
import { backupLimits, glbPrefix, jpegPrefix } from "../src/photos/backup.ts";
import { pack, unpack } from "./inventory.ts";

test("a local proposal carries the original reference and leaves the source untouched", async () => {
  const dir = await mkdtemp(join(tmpdir(), "furnis-test-"));
  const photoId = "01".repeat(16);
  const modelId = "02".repeat(16);
  const model = Buffer.from(tetrahedronGlb());
  const desk = { id: "desk", modelId, kind: "desk", x: 1, z: 2, angle: 0, photoIds: [photoId] };
  const map = {
    ...createBlankMap(), furniture: [desk],
    embeddedPhotos: { [photoId]: jpegPrefix + jpeg },
    embeddedModels: { [modelId]: glbPrefix + model.toString("base64") },
  };
  const file = join(dir, "input.json");
  let folder: string | undefined;
  try {
    await writeFile(file, JSON.stringify(map));
    folder = await unpack(file);
    const plan = join(folder, "apartment.json");
    const draft = JSON.parse(await readFile(plan, "utf8"));
    expect(draft.embeddedPhotos).toBeUndefined();
    expect(draft.embeddedModels).toBeUndefined();
    const modelPath = join(folder, modelId + ".glb");
    expect(await readFile(modelPath)).toEqual(model);
    expect(await readFile(join(folder, photoId + ".jpg"), "base64")).toBe(jpeg);
    draft.furniture[0].belongings = [addFromPreset("mug", [], 1.4, 0.7)];
    draft.furniture[0].belongings[0].modelId = modelId;
    await writeFile(plan, JSON.stringify(draft));
    const proposal = JSON.parse(await readFile(await pack(folder), "utf8"));
    expect(proposal.embeddedPhotos).toEqual(map.embeddedPhotos);
    expect(proposal.embeddedModels).toEqual(map.embeddedModels);
    expect(proposal.furniture[0].belongings[0].modelId).toBe(modelId);
    await writeFile(modelPath, "invalid");
    await expect(pack(folder)).rejects.toThrow(/GLB/i);
    expect(proposal.furniture[0].belongings[0].kind).toBe("mug");
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(map);
  } finally {
    if (folder) await rm(folder, { recursive: true });
    await rm(dir, { recursive: true });
  }
});

test("pack rejects a linked inventory manifest", async () => {
  const folder = await mkdtemp(join(tmpdir(), "furnis-link-"));
  try {
    await writeFile(join(folder, "plan.json"), JSON.stringify(createBlankMap()));
    await symlink("plan.json", join(folder, "apartment.json"));
    await expect(pack(folder)).rejects.toThrow();
  } finally {
    await rm(folder, { recursive: true });
  }
});

test("packing and unpacking reject oversized JPEG dimensions", async () => {
  const folder = await mkdtemp(join(tmpdir(), "furnis-photo-"));
  const id = "13".repeat(16);
  const bytes = oversizedJpeg();
  const map = {
    ...createBlankMap(),
    furniture: [{ id: "piece", kind: "desk", x: 0, z: 0, photoIds: [id] }],
    embeddedPhotos: { [id]: jpegPrefix + bytes.toString("base64") },
  };
  const path = join(folder, "apartment.json");
  try {
    await writeFile(path, JSON.stringify(map));
    await writeFile(join(folder, id + ".jpg"), bytes);
    await expect(pack(folder)).rejects.toThrow("megapixel");
    await expect(unpack(path)).rejects.toThrow("megapixel");
  } finally {
    await rm(folder, { recursive: true });
  }
});

test("packing enforces the file size limit and rejects linked attachments", async () => {
  const folder = await mkdtemp(join(tmpdir(), "furnis-attachment-"));
  const id = "21".repeat(16);
  const photo = join(folder, id + ".jpg");
  try {
    const map = { ...createBlankMap(), furniture: [{ kind: "desk", x: 0, z: 0, photoIds: [id] }] };
    await writeFile(join(folder, "apartment.json"), JSON.stringify(map));
    await writeFile(photo, Buffer.from(jpeg, "base64"));
    await truncate(photo, backupLimits.photoBytes + 1);
    await expect(pack(folder)).rejects.toThrow("oversized");
    await rm(photo);
    await writeFile(join(folder, "other.jpg"), Buffer.from(jpeg, "base64"));
    await symlink("other.jpg", photo);
    await expect(pack(folder)).rejects.toThrow();
  } finally {
    await rm(folder, { recursive: true });
  }
});
