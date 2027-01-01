import { expect, test } from "bun:test";
import { tetrahedronGlb } from "./glb-fixture.ts";
import { validateGlb } from "./validate.ts";

test("static GLB validation counts repeated instances without any network or graphics context", () => {
  const file = tetrahedronGlb(doc => {
    doc.nodes.push({ mesh: 0, translation: [0, 0, 0] });
    doc.scenes[0].nodes.push(1);
  });
  expect(validateGlb(file)).toEqual({ triangles: 8, draws: 2, pixels: 0 });
});

test("rejects external files, data URIs, unsupported extensions and animated meshes", () => {
  for (const uri of ["texture.png", "https://example.com/image.jpg", "data:image/jpeg;base64,AA=="]) {
    expect(() => validateGlb(tetrahedronGlb(doc => Object.assign(doc, { images: [{ uri }] })))).toThrow("embedded");
  }
  expect(() => validateGlb(tetrahedronGlb(doc => {
    Object.assign(doc.nodes[0], { extensions: { EXT_mesh_gpu_instancing: {} } });
  }))).toThrow("extensions");
  expect(() => validateGlb(tetrahedronGlb(doc => Object.assign(doc, { animations: [{}] })))).toThrow("static");
});

test("rejects missing data, cycles, large layouts and unsafe decoder inputs", () => {
  expect(() => validateGlb(tetrahedronGlb().slice(0, -4))).toThrow();
  const invalidIndex = tetrahedronGlb();
  new Uint8Array(invalidIndex)[invalidIndex.byteLength - 1] = 100;
  expect(() => validateGlb(invalidIndex)).toThrow();
  expect(() => validateGlb(tetrahedronGlb(doc => { doc.accessors[0].count = 9_000_000; }))).toThrow();
  expect(() => validateGlb(tetrahedronGlb(doc => { doc.bufferViews[0].byteLength = 10000; }))).toThrow();
  expect(() => validateGlb(tetrahedronGlb(doc => Object.assign(doc.nodes[0], { children: [0] })))).toThrow();
  expect(() => validateGlb(tetrahedronGlb(doc => {
    doc.meshes[0].primitives = Array(65).fill(doc.meshes[0].primitives[0]);
  }))).toThrow("mesh parts");
  const invalidImage = tetrahedronGlb(doc => Object.assign(doc, {
    images: [{ mimeType: "image/png", bufferView: 0 }],
  }));
  const header = new DataView(invalidImage, invalidImage.byteLength - 60);
  header.setUint32(0, 0x89504e47);
  header.setUint32(4, 0x0d0a1a0a);
  header.setUint32(12, 0x49484452);
  header.setUint32(16, 50000);
  header.setUint32(20, 50000);
  expect(() => validateGlb(invalidImage)).toThrow("2048");
});

test("accessor offsets and strides must align even when the last element fits", () => {
  for (const [viewOffset, offset, stride] of [[1, 0, 12], [0, 1, 12], [0, 0, 13]]) {
    const file = tetrahedronGlb(doc => {
      Object.assign(doc.bufferViews[0], { byteOffset: viewOffset, byteLength: 54, byteStride: stride });
      Object.assign(doc.accessors[0], { byteOffset: offset });
    });
    expect(() => validateGlb(file)).toThrow();
  }
});

test("distinct overlapping attributes count against the geometry budget", () => {
  const file = tetrahedronGlb(doc => {
    doc.accessors = Array(12).fill({ ...doc.accessors[0], count: 300000 });
    const primitive = doc.meshes[0].primitives[0];
    Reflect.deleteProperty(primitive, "indices");
    for (let i = 1; i < 12; i++) Object.assign(primitive.attributes, { ["_EXTRA" + i]: i });
    doc.bufferViews = [{ buffer: 0, byteLength: 3600000 }];
    doc.buffers[0].byteLength = 3600000;
  });
  const padded = new Uint8Array(file.byteLength - 60 + 3600000);
  padded.set(new Uint8Array(file));
  const view = new DataView(padded.buffer);
  view.setUint32(8, padded.length, true);
  view.setUint32(file.byteLength - 68, 3600000, true);
  expect(() => validateGlb(padded.buffer)).toThrow("geometry");
});

test("a shared interleaved buffer counts once and must contain its entire final stride", () => {
  const size = 300000 * 40;
  function interleaved(trim: number) {
    const file = tetrahedronGlb(doc => {
      doc.accessors = [0, 12, 24].map(byteOffset => ({ ...doc.accessors[0], count: 300000, byteOffset }));
      const primitive = doc.meshes[0].primitives[0];
      Reflect.deleteProperty(primitive, "indices");
      Object.assign(primitive.attributes, { NORMAL: 1, COLOR_0: 2 });
      doc.bufferViews = [Object.assign({ buffer: 0, byteLength: size - trim }, { byteStride: 40 })];
      doc.buffers[0].byteLength = size;
    });
    const padded = new Uint8Array(file.byteLength - 60 + size);
    padded.set(new Uint8Array(file));
    const view = new DataView(padded.buffer);
    view.setUint32(8, padded.length, true);
    view.setUint32(file.byteLength - 68, size, true);
    return padded.buffer;
  }
  expect(validateGlb(interleaved(0)).triangles).toBe(100_000);
  expect(() => validateGlb(interleaved(4))).toThrow();
});
