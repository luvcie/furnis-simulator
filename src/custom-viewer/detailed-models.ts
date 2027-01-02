import { Mesh, Vector3, type Group } from "three";
import { disposeTemplate, parseTemplate } from "../models/template.ts";
import type { Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { readModel } from "../models/storage.ts";
import { validateGlb } from "../models/validate.ts";

type Target = MapFurnitureItem | Belonging;
type Model = ReturnType<typeof validateGlb> & { template: Group; bytes: number };
type Dimensions = { width: number; height: number; depth: number };

// Limit aggregate cost as well as file size. Repeated models share memory but still cost draw calls.
const budget = { bytes: 48 * 1024 * 1024, pixels: 16 * 1024 * 1024, draws: 192, triangles: 400_000 };

export class ApartmentModels {
  constructor(private readonly previewVisible?: ReadonlySet<Belonging>) {}

  private cache = new Map<string, Model | null>();
  private placements = new WeakMap<Target, Model>();
  private used = { bytes: 0, pixels: 0, draws: 0, triangles: 0 };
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
    const used = this.used;
    for (const piece of pieces) {
      const targets: Target[] = [piece, ...(piece.belongings ?? []).filter(entry =>
        entry.location === "top" || this.previewVisible?.has(entry))];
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
            if (used.bytes + blob.size > budget.bytes) throw new Error("The apartment model memory limit was reached.");
            const buffer = await blob.arrayBuffer();
            if (this.disposed) return;
            if (!this.cache.has(id)) continue;
            const cost = validateGlb(buffer);
            if (used.pixels + cost.pixels > budget.pixels || used.draws + cost.draws > budget.draws ||
                used.triangles + cost.triangles > budget.triangles) {
              throw new Error("The apartment rendering limit was reached.");
            }
            const template = await parseTemplate(buffer);
            if (this.disposed || !this.cache.has(id)) {
              disposeTemplate(template);
              continue;
            }
            model = { template, bytes: blob.size, ...cost };
            this.cache.set(id, model);
            used.pixels += cost.pixels;
            used.bytes += blob.size;
          } catch (error) {
            if (!this.disposed && this.cache.has(id)) onFallback(error instanceof Error ? error.message : "Could not read the model.");
            continue;
          }
        }
        if (!model || this.removed.has(piece)) continue;
        if (used.draws + model.draws > budget.draws || used.triangles + model.triangles > budget.triangles) {
          onFallback("The apartment rendering limit was reached.");
          continue;
        }
        used.draws += model.draws;
        used.triangles += model.triangles;
        this.placements.set(target, model);
        changed = true;
      }
      if (changed && !this.disposed && !this.removed.has(piece)) onReady(piece);
    }
  }

  instantiate(target: Target, dimensions: Dimensions, furnitureId: string) {
    const template = this.placements.get(target)?.template;
    if (!template) return;
    // Clones share geometry, materials and textures. Only the cache disposes those resources.
    const instance = template.clone();
    instance.scale.multiply(new Vector3(dimensions.width, dimensions.height, dimensions.depth));
    instance.traverse(node => {
      if (node instanceof Mesh) node.userData.furnitureId = furnitureId;
    });
    return instance;
  }

  remove(piece: MapFurnitureItem, unusedIds: string[]) {
    this.removed.add(piece);
    for (const target of [piece, ...(piece.belongings ?? [])]) {
      const model = this.placements.get(target);
      if (!model) continue;
      this.used.draws -= model.draws;
      this.used.triangles -= model.triangles;
      this.placements.delete(target);
    }
    for (const id of unusedIds) {
      const model = this.cache.get(id);
      if (model) {
        this.used.bytes -= model.bytes;
        this.used.pixels -= model.pixels;
        disposeTemplate(model.template);
      }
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
