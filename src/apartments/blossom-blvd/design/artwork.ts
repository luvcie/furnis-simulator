import { SRGBColorSpace, Texture } from "three";

export interface PhotoTextureEntry {
  aspect: number;
  map: Texture;
}

const photoTextureCache = new Map<string, PhotoTextureEntry>();
function isPhotoDataUrl(dataUrl: unknown): dataUrl is string {
  return (
    typeof dataUrl == "string" &&
    dataUrl.length > 100 &&
    dataUrl.length < 48e4 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(dataUrl)
  );
}
async function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw Error("Unknown image");
  return image;
}
async function loadPhotoTexture(dataUrl: string): Promise<PhotoTextureEntry> {
  if (photoTextureCache.has(dataUrl)) return photoTextureCache.get(dataUrl)!;
  if (!isPhotoDataUrl(dataUrl)) throw Error("Invalid photo");
  const image = await decodeImage(dataUrl);
  if (image.naturalWidth > 1600 || image.naturalHeight > 1600) throw Error("Unknown size");
  const map = new Texture(image);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  map.userData.mimeType = "image/jpeg";
  const options: PhotoTextureEntry = { aspect: image.naturalWidth / image.naturalHeight, map };
  photoTextureCache.set(dataUrl, options);
  return options;
}
const cachedPhotoTexture = (dataUrl: string): PhotoTextureEntry | undefined => photoTextureCache.get(dataUrl);
const preloadLayoutPhotos = (layout: { items: Array<{ image?: string }> }): Promise<PhotoTextureEntry[]> =>
  Promise.all(
    [...new Set(layout.items.map((item) => item.image).filter((image): image is string => Boolean(image)))].map(
      loadPhotoTexture,
    ),
  );
async function prepareUploadedPhoto(file: File | null | undefined): Promise<{ kind: string; image: string }> {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 25e6)
    throw Error("Choose a PNG, JPG or WebP under 25 MB");
  const value = URL.createObjectURL(file);
  try {
    const image = await decodeImage(value);
    const value2 = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * value2));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * value2));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fffdf7";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let image2 = canvas.toDataURL("image/jpeg", 0.905);
    if (image2.length > 32e4) {
      image2 = canvas.toDataURL("image/jpeg", 0.766);
    }
    if (!isPhotoDataUrl(image2)) throw Error("Choose a smaller picture");
    const { aspect } = await loadPhotoTexture(image2);
    return { kind: aspect > 1.11 ? "artScene" : aspect < 0.9 ? "artPortrait" : "artSquare", image: image2 };
  } finally {
    URL.revokeObjectURL(value);
  }
}

export { isPhotoDataUrl, cachedPhotoTexture, preloadLayoutPhotos, prepareUploadedPhoto };
