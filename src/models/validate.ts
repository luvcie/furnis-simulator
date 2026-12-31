import { rasterSize } from "../photos/dimensions.ts";

export const MAX_GLB_BYTES = 16 * 1024 * 1024;
export const MAX_GLB_TRIANGLES = 100_000;

type View = { buffer: number; byteLength: number; byteOffset?: number; byteStride?: number };
type Accessor = {
  bufferView: number; byteOffset?: number; count: number; type: string; componentType: number; sparse?: unknown;
};
type Primitive = { mode?: number; indices?: number; attributes: Record<string, number>; targets?: unknown };
type Document = {
  asset: { version: string };
  buffers: { byteLength: number }[];
  bufferViews: View[];
  accessors: Accessor[];
  meshes: { primitives: Primitive[] }[];
  nodes: { mesh?: number; children?: number[] }[];
  scenes: { nodes: number[] }[];
  scene?: number;
  images?: { mimeType: string; bufferView: number }[];
  textures?: { source: number }[];
  animations?: unknown[];
  skins?: unknown[];
};

const supported = new Set([
  "KHR_materials_unlit", "KHR_texture_transform", "KHR_mesh_quantization",
  "KHR_materials_specular", "KHR_materials_ior", "KHR_materials_emissive_strength",
]);
const components: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const bytes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function check(condition: unknown, message = "Invalid GLB model. Export it again as binary glTF 2.0."): asserts condition {
  if (!condition) throw new Error(message);
}

function integer(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function readDocument(data: DataView): Document {
  check(data.byteLength >= 28 && data.getUint32(0, true) === 0x46546c67 &&
    data.getUint32(4, true) === 2 && data.getUint32(8, true) === data.byteLength);
  const size = data.getUint32(12, true);
  check(size % 4 === 0 && size <= 2 * 1024 * 1024 && size + 28 <= data.byteLength &&
    data.getUint32(16, true) === 0x4e4f534a && data.getUint32(24 + size, true) === 0x004e4942);
  const binLength = data.getUint32(20 + size, true);
  check(binLength % 4 === 0 && 28 + size + binLength === data.byteLength);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(data.buffer, 20, size));
  const doc: Document = JSON.parse(text, (key, value) => {
    check(key !== "uri", "Use a self-contained GLB with embedded textures and no linked files or data URIs.");
    if (key === "extensions") {
      check(Object.keys(value).every(name => supported.has(name)),
        "This model uses unsupported GLB extensions. Export uncompressed geometry with standard materials.");
    }
    return value;
  });
  check(doc.asset?.version === "2.0" && Array.isArray(doc.buffers) && doc.buffers.length === 1);
  const length = doc.buffers[0].byteLength;
  check(integer(length) && binLength >= length && binLength - length < 4);
  check(!doc.animations?.length && !doc.skins?.length, "Use a static GLB without animations or skinning.");
  return doc;
}

function imagePixels(data: DataView, type: string) {
  const [width, height] = rasterSize(data, type);
  check(width && height && width <= 2048 && height <= 2048,
    "Use embedded PNG or JPEG textures up to 2048 pixels per side.");
  return width * height;
}

/** Validate the static subset before handing any file to Three.js or a browser decoder. */
export function validateGlb(buffer: ArrayBuffer) {
  check(buffer.byteLength <= MAX_GLB_BYTES, "Choose a GLB up to 16 MiB.");
  try {
    const data = new DataView(buffer);
    const doc = readDocument(data);
    const binStart = 28 + data.getUint32(12, true);
    check(Array.isArray(doc.bufferViews) && Array.isArray(doc.accessors) && Array.isArray(doc.nodes) &&
      Array.isArray(doc.meshes) && Array.isArray(doc.scenes) && doc.scenes.length === 1 && (doc.scene ?? 0) === 0);
    check(doc.nodes.length <= 512 && doc.accessors.length <= 1024 && doc.bufferViews.length <= 1024,
      "Simplify this GLB before importing it.");
    let viewBytes = 0;
    for (const view of doc.bufferViews) {
      const offset = view.byteOffset ?? 0;
      check(view.buffer === 0 && integer(offset) && integer(view.byteLength) && view.byteLength > 0 &&
        offset + view.byteLength <= doc.buffers[0].byteLength);
      viewBytes += view.byteLength;
    }
    check(viewBytes <= 2 * MAX_GLB_BYTES, "The model uses too much geometry or texture memory.");
    // Distinct accessors may upload separate GPU attributes even if their bytes overlap.
    let attributeBytes = 0;
    const interleaved = new Set<string>();
    for (const accessor of doc.accessors) {
      check(!accessor.sparse && integer(accessor.bufferView), "Export static geometry without sparse accessors.");
      const view = doc.bufferViews[accessor.bufferView];
      const alignment = bytes[accessor.componentType];
      const element = components[accessor.type] * alignment;
      const stride = view?.byteStride ?? element;
      const offset = accessor.byteOffset ?? 0;
      check(view && integer(element) && integer(stride) && stride >= element && stride <= 252 &&
        integer(offset) && offset % alignment === 0 && ((view.byteOffset ?? 0) + offset) % alignment === 0 &&
        stride % alignment === 0 && integer(accessor.count) && accessor.count > 0 && accessor.count <= 300_000 &&
        offset + stride * (accessor.count - 1) + element <= view.byteLength);
      if (stride !== element) {
        // Match GLTFLoader's InterleavedBuffer cache and typed-array extent.
        const slice = Math.floor(offset / stride);
        check((slice + accessor.count) * stride <= view.byteLength && offset % stride + element <= stride);
        const key = [accessor.bufferView, accessor.componentType, slice, accessor.count].join(":");
        if (interleaved.has(key)) continue;
        interleaved.add(key);
      }
      attributeBytes += stride * accessor.count;
      check(attributeBytes <= 2 * MAX_GLB_BYTES, "The model uses too much geometry memory.");
    }
    check((doc.images?.length ?? 0) <= 16 && (doc.textures?.length ?? 0) <= 16,
      "Use up to 16 embedded textures.");
    let pixels = 0;
    const sizes = (doc.images ?? []).map(image => {
      check(integer(image.bufferView));
      const view = doc.bufferViews[image.bufferView];
      return imagePixels(new DataView(buffer, binStart + (view.byteOffset ?? 0), view.byteLength), image.mimeType);
    });
    for (const texture of doc.textures ?? []) {
      check(integer(texture.source) && sizes[texture.source]);
      pixels += sizes[texture.source];
    }
    check(pixels <= 8 * 1024 * 1024,
      "Simplify the model textures to a total of 8 megapixels or less.");

    // Count each placed mesh, including repeated uses of the same geometry.
    const visited = new Set<number>();
    let triangles = 0, draws = 0, vertices = 0;
    function visit(index: number, depth: number) {
      check(integer(index) && !visited.has(index) && depth < 64);
      visited.add(index);
      const node = doc.nodes[index];
      if (node.mesh !== undefined) {
        check(integer(node.mesh));
        for (const primitive of doc.meshes[node.mesh].primitives) {
          check((primitive.mode ?? 4) === 4 && !primitive.targets, "Use a static GLB made of triangle meshes.");
          const position = doc.accessors[primitive.attributes.POSITION];
          check(position?.type === "VEC3" && Object.values(primitive.attributes).every(id =>
            integer(id) && doc.accessors[id]?.count === position.count));
          const indices = primitive.indices === undefined ? undefined : doc.accessors[primitive.indices];
          check(primitive.indices === undefined || (integer(primitive.indices) && indices?.type === "SCALAR" &&
            [5121, 5123, 5125].includes(indices.componentType)));
          vertices += position.count;
          check(vertices <= 600_000, "Simplify the model geometry before importing it.");
          const count = indices?.count ?? position.count;
          check(count % 3 === 0);
          triangles += count / 3;
          draws++;
          check(triangles <= MAX_GLB_TRIANGLES && draws <= 64,
            "Simplify the model to at most 100,000 triangles and 64 mesh parts.");
          if (indices) {
            const view = doc.bufferViews[indices.bufferView];
            const base = binStart + (view.byteOffset ?? 0) + (indices.byteOffset ?? 0);
            const size = bytes[indices.componentType];
            check(!view.byteStride && base % size === 0);
            const Index = size === 1 ? Uint8Array : size === 2 ? Uint16Array : Uint32Array;
            for (const value of new Index(buffer, base, count)) check(value < position.count);
          }
        }
      }
      for (const child of node.children ?? []) visit(child, depth + 1);
    }
    for (const index of doc.scenes[0].nodes) visit(index, 0);
    check(triangles > 0, "This GLB has no visible triangle meshes.");
    return { triangles, draws, pixels };
  } catch (error) {
    if (error instanceof Error && error.constructor === Error) throw error;
    throw new Error("Invalid GLB model. Export it again as binary glTF 2.0.");
  }
}
