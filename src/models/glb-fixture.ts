/** A small asymmetric, offset tetrahedron that exercises centering and fitting. */
export function tetrahedronGlb(edit?: (json: ReturnType<typeof tetrahedron>) => void): ArrayBuffer {
  const json = tetrahedron();
  edit?.(json);
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = (bytes.length + 3) & ~3;
  const result = new ArrayBuffer(28 + jsonLength + 60);
  const words = new Uint32Array(result);
  words.set([0x46546c67, 2, result.byteLength, jsonLength, 0x4e4f534a]);
  const content = new Uint8Array(result, 20, jsonLength);
  content.fill(0x20);
  content.set(bytes);
  words.set([60, 0x004e4942], 5 + jsonLength / 4);
  new Float32Array(result, 28 + jsonLength, 12).set([0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4]);
  new Uint8Array(result, 28 + jsonLength + 48).set([0, 1, 3, 0, 2, 1, 0, 3, 2, 1, 2, 3]);
  return result;
}

function tetrahedron() {
  return {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, translation: [2, -1, 3] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: 60 }],
    bufferViews: [
      { buffer: 0, byteLength: 48 },
      { buffer: 0, byteOffset: 48, byteLength: 12 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [0, 0, 0], max: [2, 3, 4] },
      { bufferView: 1, componentType: 5121, count: 12, type: "SCALAR" },
    ],
  };
}
