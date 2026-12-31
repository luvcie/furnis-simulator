import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Skeleton,
  SkinnedMesh,
  Sphere,
  SphereGeometry,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mediaSource, decodeMedia, loadMediaTexture, registerAnisotropicTexture } from "../materials/textures.ts";
import { addGroup } from "../geometry/primitives.ts";
import { contactShadow } from "../materials/contact-shadows.ts";
import { shapeFoot, createToeContact, solveVisitorPose } from "./gait.ts";

const typedArrays: Record<string, any> = {
  u1: Uint8Array,
  "<u2": Uint16Array,
  "<i2": Int16Array,
  "<u4": Uint32Array,
  "<f4": Float32Array,
};
async function loadVisitorRig(): Promise<{
  bind: Record<string, [number, number, number]>;
  geometry: Record<string, BufferGeometry>;
}> {
  const value = decodeMedia("Visitor.gz");
  const value2 = new Blob([value as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  const value3 = await new Response(value2).arrayBuffer();
  const value4 = new DataView(value3).getUint32(0, true);
  const { bind, surfaces } = JSON.parse(new TextDecoder().decode(new Uint8Array(value3, 4, value4))) as {
    bind: Record<string, [number, number, number]>;
    surfaces: Record<string, Record<string, [number, string, number, number]>>;
  };
  const geometry: Record<string, BufferGeometry> = {};
  for (let [index, component] of Object.entries(surfaces)) {
    const value5 = (geometry[index] = new BufferGeometry());
    for (let [attributeName, [component2, typedArrayIndex, component3, component4]] of Object.entries(
      component,
    )) {
      const value6 = new typedArrays[typedArrayIndex](
        value3,
        4 + value4 + component2,
        component3 * component4,
      );
      if (attributeName === "index") value5.setIndex(new BufferAttribute(value6, 1));
      else if (attributeName === "ambient") {
        const bytes = new Uint8Array(component3 * 3);
        for (let index2 = 0; index2 < component3; index2++)
          bytes.fill(value6[index2], index2 * 3, index2 * 3 + 3);
        value5.setAttribute("color", new BufferAttribute(bytes, 3, true));
      } else {
        if (attributeName === "blink") {
          value5.morphTargetsRelative = true;
          value5.morphAttributes.position = [
            new BufferAttribute(
              Float32Array.from(value6, (input: number) => input / 12e5),
              3,
            ),
          ];
        } else {
          value5.setAttribute(
            attributeName,
            new BufferAttribute(value6, component4, ["uv", "normal", "skinWeight"].includes(attributeName)),
          );
        }
      }
    }
  }
  const attributes = geometry.Trousers.attributes;
  shapeFoot(attributes.position.array as Float32Array, attributes.normal.array as Int16Array);
  return { bind, geometry };
}
async function loadVisitorMaterials(): Promise<Record<string, MeshStandardMaterial>> {
  const options: Record<string, Texture> = {};
  const textureLoader = new TextureLoader();
  await Promise.all(
    ["Portrait", "Terracotta", "Twill", "Ponytail", "Trainers", "Iris", "Cable"].map(async (name) => {
      const value = (options[name] = await loadMediaTexture(textureLoader, name + ".webp"));
      value.name = name;
      registerAnisotropicTexture(value);
      if (name !== "Cable") {
        value.colorSpace = SRGBColorSpace;
      }
    }),
  );
  function callback(
    name: string,
    optionIndex: string | null,
    color: string,
    roughness: number,
    options2: Record<string, any> = {},
  ): MeshStandardMaterial {
    const material = new MeshStandardMaterial({
      color,
      roughness,
      vertexColors: true,
      ...(optionIndex ? { map: options[optionIndex] } : {}),
      ...options2,
    });
    material.name = name;
    return material;
  }
  return {
    Face: callback("Complexion", "Portrait", "#f1d2bc", 0.615),
    Eyes: callback("Iris", "Iris", "#ecf4f4", 0.194, { envMapIntensity: 1.53 }),
    Lashes: callback("Eyelashes", null, "#361f1d", 0.58, { side: DoubleSide }),
    Brows: callback("Brows", null, "#49291c", 0.63, { side: DoubleSide }),
    Hair: callback("Chestnut", "Ponytail", "#a77862", 0.568, { alphaTest: 0.325, side: DoubleSide }),
    Knit: callback("Knitted terracotta", "Terracotta", "#f6dfdc", 0.86, {
      normalMap: options.Cable,
      normalScale: new Vector2(0.86, 0.86),
      side: DoubleSide,
    }),
    Trousers: callback("linen twill", "Twill", "#efe4d6", 0.9, { side: DoubleSide }),
    Sneakers: callback("Cotton and rubber", "Trainers", "#fffdfb", 0.71, { side: DoubleSide }),
  };
}
async function createVisitor(parent: any, obstructions: () => any, choose: any) {
  const [{ bind, geometry }, component] = await Promise.all([loadVisitorRig(), loadVisitorMaterials()]);
  const root = addGroup(parent, 0, 0, 0, 0, "Visitor");
  const bones: Record<string, Bone> = {};
  const rest: Record<string, Vector3> = {};
  for (let [index, component2] of Object.entries(bind)) {
    const node = (bones[index] = new Bone());
    node.name = index;
    root.add(node);
    rest[index] = new Vector3(...component2);
    node.position.copy(rest[index]);
  }
  root.updateMatrixWorld(true);
  const value = new Skeleton(Object.values(bones));
  const surfaces: Record<string, SkinnedMesh> = {};
  for (let [name, component2] of Object.entries(geometry)) {
    const value2 = (surfaces[name] = new SkinnedMesh(component2, component[name]));
    value2.name = name;
    value2.bind(value, new Matrix4());
    value2.castShadow = value2.receiveShadow = true;
    value2.boundingSphere = new Sphere(new Vector3(0, 0.877, 0), 1.22);
    root.add(value2);
  }
  const material = new MeshStandardMaterial({ color: "#dca964", roughness: 0.225, metalness: 0.82 });
  material.name = "Satin gold";
  const mesh = new Mesh(new TorusGeometry(0.0188, 0.0029, 11, 42), material);
  mesh.position.set(-6e-4, 1.624, -0.0892).sub(rest.Head);
  mesh.rotation.x = 1.083;
  mesh.scale.x = 1.036;
  bones.Head.add(mesh);
  const geometry2 = new TorusGeometry(0.0114, 0.00149, 9, 34);
  const geometry3 = new SphereGeometry(0.0033, 11, 8);
  for (let value2 of [-1, 1]) {
    const mesh2 = new Mesh(geometry2, material);
    const mesh3 = new Mesh(geometry3, material);
    bones.Head.add(mesh2, mesh3);
    mesh3.position.set(0.0764 * value2, 1.55, 0.0346).sub(rest.Head);
    mesh2.position.copy(mesh3.position);
    mesh2.position.y -= 0.0116;
    mesh2.rotation.y = 0.74 * value2;
  }
  const broad = contactShadow(root, 0, 0.028, 0.78, 0.85, 0.016, 0.249, 2, 0.25);
  const shoes = [1, -1].map(() => {
    const mesh2 = contactShadow(root, 0, 0, 0.213, 0.385, 0.017, 0.521, 2, 0.45);
    mesh2.material = (mesh2.material as any).clone();
    return mesh2;
  });
  if (window.DecompressionStream && mediaSource("Daylight.gz"))
    for (let node of [broad, ...shoes]) node.visible = false;
  const attributes = geometry.Sneakers.attributes;
  const contact = createToeContact(
    rest,
    attributes.position.array as Float32Array,
    attributes.skinIndex.array as Uint8Array,
    attributes.skinWeight.array as Uint8Array,
  );
  const pose = solveVisitorPose({
    root,
    bones,
    rest,
    surfaces,
    shoes,
    broad,
    contact,
    obstructions,
    choose,
  });
  root.visible = false;
  return { root, pose, shoes };
}

export { createVisitor };
