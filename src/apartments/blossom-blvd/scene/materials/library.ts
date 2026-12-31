import { Color, type ColorRepresentation, DoubleSide, type Material, MeshStandardMaterial, type MeshStandardMaterialParameters, Vector2 } from "three";
import { textures, clothGrainTexture } from "./textures.ts";

export const materialCache = new Map<string, Material>();

function cachedMaterial(name: string, options: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  if (!materialCache.has(name)) {
    const material = new MeshStandardMaterial({ roughness: 0.76, ...options });
    material.name = name;
    materialCache.set(name, material);
  }
  return materialCache.get(name) as MeshStandardMaterial;
}
function matteMaterial(color: ColorRepresentation, roughness = 0.74, metalness = 0): MeshStandardMaterial {
  return cachedMaterial("mat " + color + " " + roughness + " " + metalness, { color, roughness, metalness });
}
function polishedMetal(color: ColorRepresentation = "#c79b60", roughness = 0.31): MeshStandardMaterial {
  return matteMaterial(color, roughness, 0.8);
}
const brassMaterial = () => polishedMetal("#cb9c57", 0.29);
const nickelMaterial = () => polishedMetal("#c5c9cd", 0.24);
const bronzeMaterial = () => polishedMetal("#403934", 0.39);
function fabricMaterial(color: ColorRepresentation, fabricType = "linen"): MeshStandardMaterial {
  const normalMap = fabricType === "boucle" ? textures.wool : textures.cotton;
  const normalStrength = fabricType === "velvet" ? 0.21 : fabricType === "boucle" ? 0.68 : 0.55;
  const material = cachedMaterial(fabricType + " " + color, {
    color: new Color(color).multiplyScalar(1.184),
    map: clothGrainTexture(fabricType),
    roughness: fabricType === "velvet" ? 0.735 : 0.896,
    normalMap,
    normalScale: new Vector2(normalStrength, normalStrength),
  });
  material.userData.tile = fabricType === "boucle" ? 0.45 : 0.35;
  return material;
}
function doubleSided<T extends Material>(originalMaterial: T): T {
  const cacheKey = "both " + originalMaterial.name;
  if (!materialCache.has(cacheKey)) {
    const material = originalMaterial.clone();
    material.side = DoubleSide;
    material.name = cacheKey;
    materialCache.set(cacheKey, material);
  }
  return materialCache.get(cacheKey) as T;
}
function oakMaterial(color: ColorRepresentation = "#ab7953"): MeshStandardMaterial {
  const material = cachedMaterial("oak " + color, {
    map: textures.oak,
    color: new Color(color).multiplyScalar(2.105),
    roughness: 0.435,
    normalMap: textures.grain,
    normalScale: new Vector2(0.21, 0.145),
  });
  material.userData.tile = 0.79;
  return material;
}

export {
  cachedMaterial,
  matteMaterial,
  polishedMetal,
  brassMaterial,
  nickelMaterial,
  bronzeMaterial,
  fabricMaterial,
  doubleSided,
  oakMaterial,
};
