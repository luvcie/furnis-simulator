import { Box3, Group, LoadingManager, Mesh, Texture, Vector3, type BufferGeometry, type Material } from "three";
import type { Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { readModel } from "../models/storage.ts";
import { validateGlb } from "../models/validate.ts";

type Target = MapFurnitureItem | Belonging;
type Model = ReturnType<typeof validateGlb> & { template: Group };
type Dimensions = { width: number; height: number; depth: number };

// Limit aggregate cost as well as file size. Repeated models share memory but still cost draw calls.
const budget = { bytes: 48 * 1024 * 1024, pixels: 16 * 1024 * 1024, draws: 192, triangles: 400_000 };

function disposeTemplate(template: Group) {
  const materials = new Set<Material>();
  const geometry = new Set<BufferGeometry>();
  const textures = new Set<Texture>();
  template.traverse(node => {
    if (!(node instanceof Mesh)) return;
    geometry.add(node.geometry);
    if (Array.isArray(node.material)) node.material.forEach(material => materials.add(material));
    else materials.add(node.material);
  });
  for (const geo of geometry) geo.dispose();
  for (const material of materials) {
    for (const property of Object.values(material)) {
      if (property instanceof Texture) textures.add(property);
    }
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    texture.image?.close?.();
  }
}

async function parseTemplate(bytes: ArrayBuffer) {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const manager = new LoadingManager();
  manager.setURLModifier(url => {
    if (!url.startsWith("blob:")) throw new Error("GLB textures must be embedded.");
    return url;
  });
  const { scene } = await new GLTFLoader(manager).parseAsync(bytes, "");
  const bounds = new Box3().setFromObject(scene, true);
  const size = bounds.getSize(new Vector3());
  if (!size.toArray().every(n => Number.isFinite(n) && n > 0)) {
    disposeTemplate(scene);
    throw new Error("The model needs nonzero width, depth and height.");
  }
  const center = bounds.getCenter(new Vector3());
  // Normalize once. Each placement can then use its measured dimensions as the scale.
  scene.position.sub(center.setY(bounds.min.y));
  scene.traverse(node => {
    if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
  });
  const template = new Group();
  template.scale.set(1 / size.x, 1 / size.y, 1 / size.z);
  template.add(scene);
  return template;
}

export class ApartmentModels {
  private cache = new Map<string, Model | null>();
  private placements = new WeakMap<Target, Group>();
  private removed = new WeakSet<MapFurnitureItem>();
  private disposed = false;

  /** Read sequentially to bound peak decoder memory. Keep the procedural piece until its models are ready. */
  async load(
    mapId: string,
    pieces: MapFurnitureItem[],
    onReady: (piece: MapFurnitureItem) => void,
    onFallback: (reason: string) => void,
    read = readModel,
  ) {
    let bytes = 0, pixels = 0, draws = 0, triangles = 0;
    for (const piece of pieces) {
      const targets: Target[] = [piece, ...(piece.belongings ?? []).filter(entry => entry.location === "top")];
      let changed = false;
      for (const target of targets) {
        if (this.disposed) return;
        if (this.removed.has(piece)) break;
        const id = target.modelId;
        if (!id) continue;
        let model = this.cache.get(id);
        if (model === undefined) {
          this.cache.set(id, null);
          try {
            const blob = await read(mapId, id);
            if (this.disposed) return;
            if (!this.cache.has(id)) continue;
            if (!blob) throw new Error("A local model file is missing.");
            if (bytes + blob.size > budget.bytes) throw new Error("The apartment model memory limit was reached.");
            const buffer = await blob.arrayBuffer();
            if (this.disposed) return;
            if (!this.cache.has(id)) continue;
            const cost = validateGlb(buffer);
            if (pixels + cost.pixels > budget.pixels || draws + cost.draws > budget.draws ||
                triangles + cost.triangles > budget.triangles) {
              throw new Error("The apartment rendering limit was reached.");
            }
            const template = await parseTemplate(buffer);
            if (this.disposed || !this.cache.has(id)) {
              disposeTemplate(template);
              continue;
            }
            model = { template, ...cost };
            this.cache.set(id, model);
            pixels += cost.pixels;
            bytes += blob.size;
          } catch (error) {
            if (!this.disposed && this.cache.has(id)) onFallback(error instanceof Error ? error.message : "Could not read the model.");
            continue;
          }
        }
        if (!model || this.removed.has(piece)) continue;
        if (draws + model.draws > budget.draws || triangles + model.triangles > budget.triangles) {
          onFallback("The apartment rendering limit was reached.");
          continue;
        }
        draws += model.draws;
        triangles += model.triangles;
        this.placements.set(target, model.template);
        changed = true;
      }
      if (changed && !this.removed.has(piece)) onReady(piece);
    }
  }

  instantiate(target: Target, dimensions: Dimensions, furnitureId: string) {
    const template = this.placements.get(target);
    if (!template) return;
    const instance = template.clone();
    instance.scale.multiply(new Vector3(dimensions.width, dimensions.height, dimensions.depth));
    instance.traverse(node => {
      if (node instanceof Mesh) node.userData.furnitureId = furnitureId;
    });
    return instance;
  }

  remove(piece: MapFurnitureItem, unusedIds: string[]) {
    this.removed.add(piece);
    this.placements.delete(piece);
    for (const entry of piece.belongings ?? []) this.placements.delete(entry);
    for (const id of unusedIds) {
      const model = this.cache.get(id);
      if (model) disposeTemplate(model.template);
      this.cache.delete(id);
    }
  }

  dispose() {
    this.disposed = true;
    for (const model of this.cache.values()) {
      if (model) disposeTemplate(model.template);
    }
    this.cache.clear();
    this.placements = new WeakMap();
  }
}
