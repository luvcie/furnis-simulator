import {
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Scene,
  Texture,
  Vector3,
} from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { presetLabel, isEditedLayout, designLabel } from "../design/layout-storage.ts";

function prepareExportGeometry(geometry: BufferGeometry, material: MeshStandardMaterial): BufferGeometry {
  const exportGeometry = geometry.clone();
  exportGeometry.clearGroups();
  if (!material.map && !material.normalMap && !material.alphaMap && !material.roughnessMap) {
    exportGeometry.deleteAttribute("uv");
  }
  const normal = exportGeometry.attributes.normal;
  if (normal) {
    const vector = new Vector3();
    for (let index = 0; index < normal.count; index++) {
      vector.fromBufferAttribute(normal, index);
      if (vector.lengthSq() < 1e-8) {
        vector.set(0, 1, 0);
      }
      vector.normalize();
      normal.setXYZ(index, vector.x, vector.y, vector.z);
    }
  }
  const geometry2 = mergeVertices(exportGeometry, 1e-6);
  if (geometry2 !== exportGeometry) {
    exportGeometry.dispose();
  }
  if (geometry2.index) {
    const array = geometry2.index.array;
    const entries: number[] = [];
    for (let index = 0; index < array.length; index += 3) {
      const value = array[index];
      const value2 = array[index + 1];
      const value3 = array[index + 2];
      if (value !== value2 && value2 !== value3 && value !== value3) {
        entries.push(value, value2, value3);
      }
    }
    if (entries.length !== array.length) {
      geometry2.setIndex(entries);
    }
  }
  if (material.normalMap && geometry2.attributes.uv && normal) {
    geometry2.computeTangents();
    const tangent = geometry2.attributes.tangent;
    const normal2 = geometry2.attributes.normal;
    const vector = new Vector3();
    const vector2 = new Vector3();
    const vector3 = new Vector3();
    for (let index = 0; index < tangent.count; index++) {
      vector.fromBufferAttribute(tangent, index);
      vector2.fromBufferAttribute(normal2, index);
      vector.addScaledVector(vector2, -vector.dot(vector2));
      if (!Number.isFinite(vector.lengthSq()) || vector.lengthSq() < 1e-7) {
        vector.crossVectors(vector2, Math.abs(vector2.y) > 0.9 ? vector3.set(1, 0, 0) : vector3.set(0, 1, 0));
      }
      vector.normalize();
      tangent.setXYZW(index, vector.x, vector.y, vector.z, tangent.getW(index) < 0 ? -1 : 1);
    }
  }
  return geometry2;
}
async function exportResidenceGltf(viewer: any): Promise<Blob> {
  const exportScene = new Scene();
  exportScene.name = "2016 Blossom Blvd";
  const { base, footings, canopy, firstPersonBatch } = viewer.shell;
  base.updateWorldMatrix(true, true);
  viewer.decor.updateWorldMatrix(true, true);
  const lookup = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const entries: BufferGeometry[] = [];
  const lookup2 = new Map<Texture, Texture>();
  function callback(node: Texture | null): Texture | null {
    if (!node || node.userData?.mimeType || !node.image) return node;
    if (!lookup2.has(node)) {
      const nodeCopy = node.clone();
      nodeCopy.needsUpdate = true;
      if (["cotton", "wool", "oak"].includes(node.name) || (node.image as { width?: number }).width! >= 740) {
        nodeCopy.userData.mimeType = "image/jpeg";
      }
      lookup2.set(node, nodeCopy);
    }
    return lookup2.get(node)!;
  }
  function callback2(input: MeshStandardMaterial): MeshStandardMaterial {
    if (!lookup.has(input)) {
      const inputCopy = input.clone();
      inputCopy.name =
        input.name.split(" #")[0].replaceAll(",null", "").replaceAll(",undefined", "") || "Finish";
      inputCopy.bumpMap = null;
      inputCopy.bumpScale = 1;
      inputCopy.map = callback(inputCopy.map);
      inputCopy.normalMap = callback(inputCopy.normalMap);
      inputCopy.roughnessMap = callback(inputCopy.roughnessMap);
      for (let index of ["r", "g", "b"] as const) inputCopy.color[index] = Math.min(1, inputCopy.color[index]);
      lookup.set(input, inputCopy);
    }
    return lookup.get(input)!;
  }
  function callback3(node: Object3D, input: Group) {
    const group3 = new Group();
    group3.name = node.name || "Interior";
    const value = node.matrixWorld.clone().invert();
    group3.applyMatrix4(node.matrixWorld);
    node.traverse((node2: any) => {
      if (
        !node2.isMesh ||
        !node2.material?.isMeshStandardMaterial ||
        node2.isReflector ||
        (node2.userData.effect && !node2.material.transparent)
      )
        return;
      const value2 = callback2(node2.material);
      const value3 = prepareExportGeometry(node2.geometry, value2);
      entries.push(value3);
      const mesh = new Mesh(value3, value2);
      mesh.name = node2.name || (mesh.material as MeshStandardMaterial).name;
      mesh.applyMatrix4(new Matrix4().multiplyMatrices(value, node2.matrixWorld));
      group3.add(mesh);
    });
    if (group3.children.length) {
      input.add(group3);
    }
  }
  const group = new Group();
  group.name = "Architecture";
  exportScene.add(group);
  for (let children of base.children) {
    if (children !== canopy && children !== footings && children !== firstPersonBatch) {
      callback3(children, group);
    }
  }
  const group2 = new Group();
  group2.name = isEditedLayout(viewer.design) ? designLabel(viewer.design) : presetLabel(viewer.design.key);
  exportScene.add(group2);
  for (let item of viewer.design.items) callback3(viewer.nodes.get(item.id).g, group2);
  try {
    const value = await new GLTFExporter().parseAsync(exportScene, {
      binary: true,
      onlyVisible: false,
      maxTextureSize: 1536,
      trs: true,
    });
    return new Blob([value as ArrayBuffer], { type: "model/gltf-binary" });
  } finally {
    for (let value of lookup.values()) value.dispose();
    for (let entry of entries) entry.dispose();
    for (let value of lookup2.values()) value.dispose();
  }
}

export { exportResidenceGltf };
