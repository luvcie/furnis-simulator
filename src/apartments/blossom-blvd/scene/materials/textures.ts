import {
  CanvasTexture,
  Color,
  type ColorRepresentation,
  DataTexture,
  EquirectangularReflectionMapping,
  type Group,
  HalfFloatType,
  LinearSRGBColorSpace,
  PMREMGenerator,
  RGBAFormat,
  RepeatWrapping,
  type Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { PI, lerp } from "../math.ts";

const rawImages: Record<string, HTMLImageElement> = {};
const gltfScenes: Record<string, Group> = {};
const textures: Record<string, Texture> = {};
const anisotropicTextures = new Set<Texture>();
let textureAnisotropy = 4;
const mediaSource = (filename: string): string => window.MEDIA?.[filename] ?? "";
function setTextureAnisotropy(lowSpec: boolean) {
  const next = lowSpec ? 1 : 4;
  if (next === textureAnisotropy) return;
  textureAnisotropy = next;
  for (const texture of anisotropicTextures) {
    if (texture === textures.skyline) continue;
    texture.anisotropy = next;
    texture.needsUpdate = true;
  }
}
function seededRandom(seed: number): () => number {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const mixHex = (startColor: ColorRepresentation, endColor: ColorRepresentation, amount: number): string =>
  "#" + new Color(startColor).lerp(new Color(endColor), amount).getHexString();
function createCanvas(width: number, height = width): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function registerAnisotropicTexture(texture: Texture) {
  texture.anisotropy = textureAnisotropy;
  anisotropicTextures.add(texture);
}
function configureTexture<T extends Texture>(texture: T, useSrgb = true, repeat = true): T {
  if (useSrgb) {
    texture.colorSpace = SRGBColorSpace;
  }
  if (repeat) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
  }
  texture.anisotropy = textureAnisotropy;
  anisotropicTextures.add(texture);
  texture.needsUpdate = true;
  return texture;
}
function paintTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D, width: number, height: number) => void,
  repeat = true,
): CanvasTexture {
  const canvas = createCanvas(width, height);
  paint(canvas.getContext("2d")!, width, height);
  return configureTexture(new CanvasTexture(canvas), true, repeat);
}
const textureLoader = new TextureLoader();
function mediaMimeType(filename: string): string {
  if (filename.endsWith(".webp")) return "image/webp";
  if (filename.endsWith(".png")) return "image/png";
  if (filename.endsWith(".jpg") || filename.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}
async function loadMediaTexture(loader: TextureLoader, filename: string): Promise<Texture> {
  const direct = window.MEDIA_BYTES?.[filename];
  if (direct && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const objectUrl = URL.createObjectURL(
      new Blob([direct as unknown as BlobPart], { type: mediaMimeType(filename) }),
    );
    try {
      return await loader.loadAsync(objectUrl);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  return loader.loadAsync(mediaSource(filename));
}
function decodeMedia(filename: string): ArrayBuffer {
  const direct = window.MEDIA_BYTES?.[filename];
  if (direct) {
    return direct.buffer.slice(direct.byteOffset, direct.byteOffset + direct.byteLength) as ArrayBuffer;
  }
  const decoded = atob(mediaSource(filename).split(",")[1]);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes.buffer;
}
async function loadSceneAssets(renderer: WebGLRenderer, scene: Scene) {
  const textureFiles = [
    ["oak", "white_oak_veneer_diff_1k.jpg"],
    ["cotton", "rough_linen_nor_gl_1k.jpg"],
    ["wool", "wool_boucle_nor_gl_1k.jpg"],
    ["skyline", "Skyline.png"],
    ["crown", "Crown.webp"],
    ["houses", "Masonry.webp"],
    ["silver", "Silver.webp"],
    ["leaves", "Leaves.webp"],
    ["grain", "white_oak_veneer_nor_gl_1k.jpg"],
  ];
  const gltfLoader = new GLTFLoader();
  await Promise.all([
    ...textureFiles.map(async ([textureFile, textureFile2]) => {
      const value = await loadMediaTexture(textureLoader, textureFile2);
      value.name = textureFile;
      textures[textureFile] = configureTexture(value, !["cotton", "wool", "grain"].includes(textureFile));
      rawImages[textureFile] = value.image;
    }),
    ...[
      ["plant", "potted_plant_02.glb"],
      ["seat", "modern_arm_chair_01.glb"],
    ].map(async ([gltfSceneIndex, input]) => {
      const viewer = await gltfLoader.parseAsync(decodeMedia(input), "");
      gltfScenes[gltfSceneIndex] = viewer.scene;
    }),
  ]);
  textures.leaves.userData.mimeType = "image/png";
  const hdr = new HDRLoader().parse(decodeMedia("white_home_studio_1k.hdr"));
  const environmentMap = new DataTexture(hdr.data, hdr.width, hdr.height, RGBAFormat, HalfFloatType);
  environmentMap.mapping = EquirectangularReflectionMapping;
  environmentMap.colorSpace = LinearSRGBColorSpace;
  environmentMap.flipY = true;
  environmentMap.needsUpdate = true;
  const pmrem = new PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromEquirectangular(environmentMap);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 0.58;
  scene.environmentRotation.y = 2.2;
  environmentMap.dispose();
  pmrem.dispose();
}
function cachedTexture<T extends Texture = Texture>(key: string, createTexture: () => T): T {
  return (textures[key] || (textures[key] = createTexture())) as T;
}
function clothGrainTexture(fabricType: string): CanvasTexture {
  return cachedTexture("cloth-grain" + fabricType, () =>
    paintTexture(512, 512, (context, width, height) => {
      const random = seededRandom(83);
      const imageData = context.createImageData(width, height);
      const value = fabricType === "boucle" ? 1.4 : fabricType === "velvet" ? 0.68 : 1.05;
      const value2 = Array.from({ length: 256 }, () => random() * 16 - 8);
      const value3 = Array.from({ length: 256 }, () => random() - 0.5);
      const callback = (input: number, input2: number) => value3[(input & 15) + 16 * (input2 & 15)];
      for (let index = 0; index < height; index++)
        for (let index2 = 0; index2 < width; index2++) {
          const offset =
            value2[index2 >> 1] +
            value2[index >> 1] * 0.8 +
            Math.sin((index2 * PI) / 2) * Math.sin((index * PI) / 2) * 6;
          const offset2 =
            Math.sin((29 * index) / width + Math.sin(index2 * 0.135)) * Math.cos(index2 * 0.063) * 3;
          const offset3 = index2 / 32;
          const offset4 = index / 32;
          const offset5 = offset3 | 0;
          const offset6 = offset4 | 0;
          const value4 = lerp(
            lerp(callback(offset5, offset6), callback(offset5 + 1, offset6), offset3 - offset5),
            lerp(callback(offset5, offset6 + 1), callback(offset5 + 1, offset6 + 1), offset3 - offset5),
            offset4 - offset6,
          );
          const value5 = fabricType === "boucle" ? Math.sin(index2 * 0.63 + Math.sin(index * 0.61)) * 5 : 0;
          const index3 = (index * width + index2) * 4;
          const offset7 =
            228 +
            value * (offset + offset2 + random() * 49 - 24.5 + value5) +
            value4 * (fabricType === "velvet" ? 19 : 12);
          imageData.data[index3] = imageData.data[index3 + 1] = imageData.data[index3 + 2] = offset7;
          imageData.data[index3 + 3] = 255;
        }
      context.putImageData(imageData, 0, 0);
    }),
  );
}

export {
  rawImages,
  gltfScenes,
  textures,
  mediaSource,
  seededRandom,
  mixHex,
  paintTexture,
  decodeMedia,
  loadMediaTexture,
  loadSceneAssets,
  setTextureAnisotropy,
  registerAnisotropicTexture,
  cachedTexture,
  clothGrainTexture,
};
