import { Box3, Group, LoadingManager, Mesh, Texture, Vector3, type BufferGeometry, type Material } from "three";

export function disposeTemplate(template: Group) {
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

/** Both saveModel and ApartmentModels.load validate the bytes before parsing, so the viewer can check its budget first. */
export async function parseTemplate(bytes: ArrayBuffer) {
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
