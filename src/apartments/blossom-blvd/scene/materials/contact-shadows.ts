import { MeshBasicMaterial, type Object3D } from "three";
import { clamp } from "../math.ts";
import { paintTexture, cachedTexture } from "./textures.ts";
import { materialCache } from "./library.ts";
import { addFlatPlane } from "../geometry/primitives.ts";

function blobTexture(falloffStart = 0.72, shapeExponent = 4) {
  const cacheKey = "cloud" + falloffStart + "-" + shapeExponent;
  return cachedTexture(cacheKey, () =>
    paintTexture(
      128,
      128,
      (context, width, height) => {
        const imageData = context.createImageData(width, height);
        for (let index = 0; index < height; index++)
          for (let index2 = 0; index2 < width; index2++) {
            const value = Math.abs(((index2 + 0.5) / width) * 2 - 1);
            const value2 = Math.abs(((index + 0.5) / height) * 2 - 1);
            const offset = (value ** shapeExponent + value2 ** shapeExponent) ** (1 / shapeExponent);
            const clampedValue = clamp((1 - offset) / (1 - falloffStart), 0, 1);
            const index3 = 4 * (index * width + index2);
            imageData.data[index3] = imageData.data[index3 + 1] = imageData.data[index3 + 2] = 255;
            imageData.data[index3 + 3] = Math.round(
              255 * clampedValue * clampedValue * (3 - 2 * clampedValue),
            );
          }
        context.putImageData(imageData, 0, 0);
      },
      false,
    ),
  );
}
function contactShadow(
  parent: Object3D,
  x: number,
  z: number,
  width: number,
  depth: number,
  y = 0.015,
  opacity = 0.28,
  shapeExponent = 4,
  falloffStart = 0.39,
) {
  const cacheKey = "shadow" + [opacity, shapeExponent, falloffStart];
  if (!materialCache.has(cacheKey)) {
    materialCache.set(
      cacheKey,
      new MeshBasicMaterial({
        color: 2300175,
        transparent: true,
        opacity,
        map: blobTexture(falloffStart, shapeExponent),
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
  }
  const plane = addFlatPlane(parent, materialCache.get(cacheKey), x, z, width, depth, y);
  plane.userData.effect = true;
  plane.renderOrder = 1;
  return plane;
}

export { contactShadow };
