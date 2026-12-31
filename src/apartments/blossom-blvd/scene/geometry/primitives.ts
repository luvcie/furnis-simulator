import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { PI, tau, vec3 } from "../math.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { textures } from "../materials/textures.ts";
import { cachedMaterial, matteMaterial } from "../materials/library.ts";

function addGroup(parent: Object3D | null | undefined, x = 0, y = 0, z = 0, rotation = 0, name = ""): Group {
  const group = new Group();
  group.position.set(x, y, z);
  group.rotation.y = rotation;
  group.name = name;
  parent?.add(group);
  return group;
}
function addMesh(
  parent: Object3D | null | undefined,
  geometry: BufferGeometry,
  materialOrColor: any,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true,
): Mesh {
  const mesh = new Mesh(
    geometry,
    materialOrColor?.isMaterial ? materialOrColor : matteMaterial(materialOrColor),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent?.add(mesh);
  return mesh;
}
function scaleUv(geometry: BufferGeometry, scaleU: number, scaleV: number): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  for (let vertex = 0; vertex < uv.count; vertex++)
    uv.setXY(vertex, uv.getX(vertex) * scaleU, uv.getY(vertex) * scaleV);
  return geometry;
}
function addBox(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  radius = 0,
  segments = 1,
): Mesh {
  const geometry =
    radius > 0
      ? new RoundedBoxGeometry(width, height, depth, segments, radius)
      : new BoxGeometry(width, height, depth);
  const tileSize = material?.userData?.tile;
  if (tileSize) {
    const uv = geometry.attributes.uv;
    for (let vertex = 0; vertex < uv.count; vertex++) {
      const faceAxis = Math.floor((vertex * 3) / uv.count);
      const u2 = uv.getX(vertex);
      const v = uv.getY(vertex);
      const faceWidth = faceAxis === 0 ? depth : width;
      const faceHeight = faceAxis === 1 ? depth : height;
      if (material.map === textures.oak && faceWidth > faceHeight) {
        uv.setXY(vertex, (v * faceHeight) / tileSize, (u2 * faceWidth) / tileSize);
      } else {
        uv.setXY(vertex, (u2 * faceWidth) / tileSize, (v * faceHeight) / tileSize);
      }
    }
  }
  return addMesh(parent, geometry, material, x, y, z);
}
function addPlane(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  yaw = 0,
): Mesh {
  const plane = addMesh(parent, new PlaneGeometry(width, height), material, x, y, z, false);
  plane.rotation.y = yaw;
  return plane;
}
function addFlatPlane(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  z: number,
  width: number,
  depth: number,
  y = 0.001,
): Mesh {
  const plane = addPlane(parent, material, x, y, z, width, depth);
  plane.rotation.x = -PI / 2;
  return plane;
}
function addCylinder(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  topRadius: number,
  height: number,
  bottomRadius = topRadius,
  segments = 24,
): Mesh {
  const geometry = new CylinderGeometry(topRadius, bottomRadius, height, segments);
  const tileSize = material?.userData?.tile;
  if (tileSize) {
    scaleUv(geometry, (PI * (topRadius + bottomRadius)) / tileSize, height / tileSize);
  }
  return addMesh(parent, geometry, material, x, y, z);
}
function addEllipsoid(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  radiusX: number,
  radiusY: number,
  radiusZ: number,
  segments = 16,
): Mesh {
  const geometry = new SphereGeometry(1, segments, Math.max(6, Math.round(segments * 0.62)));
  geometry.scale(radiusX, radiusY, radiusZ);
  const tileSize = material?.userData?.tile;
  if (tileSize) {
    scaleUv(geometry, (tau * radiusX) / tileSize, (PI * radiusY) / tileSize);
  }
  return addMesh(parent, geometry, material, x, y, z);
}
function addDisc(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  radius: number,
  tubeRadius: number,
  segments = 40,
): Mesh {
  const disc = addMesh(parent, new TorusGeometry(radius, tubeRadius, 6, segments), material, x, y, z);
  disc.rotation.x = PI / 2;
  return disc;
}
function addRod(
  parent: Object3D | null | undefined,
  material: any,
  start: [number, number, number],
  end: [number, number, number],
  endRadius: number,
  startRadius = endRadius,
  segments = 10,
): Mesh {
  const startPoint = new Vector3(...start);
  const endPoint = new Vector3(...end);
  const center = startPoint.clone().lerp(endPoint, 0.5);
  const cylinder = addCylinder(
    parent,
    material,
    center.x,
    center.y,
    center.z,
    startRadius,
    endPoint.distanceTo(startPoint),
    endRadius,
    segments,
  );
  cylinder.quaternion.setFromUnitVectors(vec3(0, 1, 0), endPoint.sub(startPoint).normalize());
  return cylinder;
}
function addTube(
  parent: Object3D | null | undefined,
  material: any,
  points: Array<Vector3 | [number, number, number]>,
  radius = 0.005,
  closed = false,
  segments = 24,
  radialSegments = 7,
): Mesh {
  const curve = new CatmullRomCurve3(
    points.map((point) => (Array.isArray(point) ? new Vector3(...point) : point)),
    closed,
    "centripetal",
  );
  return addMesh(parent, new TubeGeometry(curve, segments, radius, radialSegments, closed), material);
}
function addLathe(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  profile: Array<[number, number]>,
  segments = 36,
): Mesh {
  const geometry = new LatheGeometry(
    profile.map(([input, input2]) => new Vector2(Math.max(1e-4, input), input2)),
    segments,
  );
  if (material?.userData?.tile) {
    scaleUv(
      geometry,
      (Math.max(...profile.map((input) => input[0])) * tau) / material.userData.tile,
      Math.max(...profile.map((input) => input[1])) / material.userData.tile,
    );
  }
  return addMesh(parent, geometry, material, x, y, z);
}
function addVessel(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  rim = 0.008,
  segments = 52,
): Mesh {
  const rimRadius = Math.min(height * 0.49, rim);
  const halfHeight = height * 0.5;
  const vessel = addLathe(
    parent,
    material,
    x,
    y,
    z,
    [
      [0, -halfHeight],
      [radius - rimRadius, -halfHeight],
      [radius - rimRadius * 0.26, -halfHeight + rimRadius * 0.22],
      [radius, -halfHeight + rimRadius],
      [radius, halfHeight - rimRadius],
      [radius - rimRadius * 0.24, halfHeight - rimRadius * 0.24],
      [radius - rimRadius, halfHeight],
      [0, halfHeight],
    ],
    segments,
  );
  if (material?.name?.startsWith("Veined stone")) {
    const { uv, position } = vessel.geometry.attributes;
    const value = Math.max(material.userData.tile, 2.008 * radius);
    for (let index = 0; index < uv.count; index++)
      uv.setXY(index, 0.5 + position.getX(index) / value, 0.5 - position.getZ(index) / value);
  }
  return vessel;
}
function addSurface(
  parent: Object3D | null | undefined,
  material: any,
  columns: number,
  rows: number,
  vertexAt: (u: number, v: number) => [number, number, number],
  repeatU = 1,
  repeatV = 1,
): Mesh {
  const positions: number[] = [];
  const texcoords: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const u2 = column / columns;
      const v = row / rows;
      positions.push(...vertexAt(u2, v));
      texcoords.push(u2 * repeatU, v * repeatV);
      if (column && row) {
        const vertexIndex = row * (columns + 1) + column;
        indices.push(
          vertexIndex - columns - 2,
          vertexIndex - columns - 1,
          vertexIndex,
          vertexIndex - columns - 2,
          vertexIndex,
          vertexIndex - 1,
        );
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(texcoords, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return addMesh(parent, geometry, material);
}
function roundedRectShape(width: number, height: number, radius: number): Shape {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const cornerRadius = Math.min(halfWidth, halfHeight, radius);
  const shape = new Shape();
  shape.moveTo(halfWidth - cornerRadius, halfHeight);
  shape.lineTo(-halfWidth + cornerRadius, halfHeight);
  shape.absarc(-halfWidth + cornerRadius, halfHeight - cornerRadius, cornerRadius, PI / 2, PI, false);
  shape.lineTo(-halfWidth, -halfHeight + cornerRadius);
  shape.absarc(-halfWidth + cornerRadius, -halfHeight + cornerRadius, cornerRadius, PI, PI * 1.5, false);
  shape.lineTo(halfWidth - cornerRadius, -halfHeight);
  shape.absarc(halfWidth - cornerRadius, -halfHeight + cornerRadius, cornerRadius, PI * 1.5, tau, false);
  shape.lineTo(halfWidth, halfHeight - cornerRadius);
  shape.absarc(halfWidth - cornerRadius, halfHeight - cornerRadius, cornerRadius, 0, PI / 2, false);
  shape.closePath();
  return shape;
}
function addRoundedSlab(
  parent: Object3D | null | undefined,
  material: any,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.003,
): Mesh {
  const shape = roundedRectShape(width, height, radius);
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !!bevel,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 12,
  });
  const tileSize = material?.userData?.tile || 1;
  scaleUv(geometry, 1 / tileSize, 1 / tileSize);
  return addMesh(parent, geometry, material, x, y, z - depth / 2);
}
function isBatchablePlainMaterial(material: any): boolean {
  return (
    material?.isMeshStandardMaterial &&
    typeof material.name === "string" &&
    material.name.startsWith("mat ") &&
    !material.map &&
    !material.normalMap &&
    !material.roughnessMap &&
    !material.bumpMap &&
    !material.emissiveMap &&
    !material.alphaMap &&
    !material.transparent &&
    !material.vertexColors &&
    !material.defines?.WINDOW_PANE
  );
}
function vertexColoredMaterialFor(material: any) {
  const key = `mat-vc ${material.roughness} ${material.metalness} ${material.side}`;
  return cachedMaterial(key, {
    color: 0xffffff,
    roughness: material.roughness,
    metalness: material.metalness,
    side: material.side,
    vertexColors: true,
  });
}
function freezeStaticTree(node: Object3D, freezeRoot = false): void {
  node.updateMatrixWorld(true);
  node.traverse((child: any) => {
    if (child === node && !freezeRoot) return;
    if (child.isSkinnedMesh || child.isBone) return;
    child.matrixAutoUpdate = false;
  });
}
function mergeStatics<T extends Object3D>(node: T): T {
  node.updateWorldMatrix(true, true);
  const inverseRoot = node.matrixWorld.clone().invert();
  const lookup = new Map<string, { items: any[]; batchPlain: boolean; material: any; isEffect: boolean }>();
  const matrix = new Matrix4();
  node.traverse((child: any) => {
    if (!child.isMesh) return;
    if (child.isReflector || child.userData.separate || Array.isArray(child.material)) return;
    const mat = child.material;
    const isEffect = !!child.userData.effect;
    const batchPlain = !isEffect && isBatchablePlainMaterial(mat);
    const key = batchPlain
      ? `vc:${mat.roughness}:${mat.metalness}:${mat.side}:${child.castShadow}:${child.receiveShadow}:${child.renderOrder}`
      : `${mat.uuid}:${child.castShadow}:${child.receiveShadow}:${child.renderOrder}:${isEffect}:${!!child.geometry.attributes.color}`;
    let bucket = lookup.get(key);
    if (!bucket) {
      bucket = { items: [], batchPlain, material: mat, isEffect };
      lookup.set(key, bucket);
    }
    bucket.items.push(child);
  });
  for (let { items, batchPlain, material, isEffect } of lookup.values()) {
    if (items.length < 2) continue;
    const hasVertexColor = batchPlain || items.some((item) => !!item.geometry.attributes.color);
    const mergedInputs = items.map((item) => {
      const geometryCopy = item.geometry.clone();
      for (let key in geometryCopy.attributes) {
        if (key !== "position" && key !== "normal" && key !== "uv" && !(hasVertexColor && key === "color")) {
          geometryCopy.deleteAttribute(key);
        }
      }
      const vertexCount = geometryCopy.attributes.position.count;
      if (!geometryCopy.index) {
        const indices = new (vertexCount > 65535 ? Uint32Array : Uint16Array)(vertexCount);
        for (let index = 0; index < vertexCount; index++) indices[index] = index;
        geometryCopy.setIndex(new BufferAttribute(indices, 1));
      }
      if (!geometryCopy.attributes.uv) {
        geometryCopy.setAttribute("uv", new Float32BufferAttribute(new Float32Array(vertexCount * 2), 2));
      }
      if (hasVertexColor && !geometryCopy.attributes.color) {
        const colors = new Float32Array(vertexCount * 3);
        const c = batchPlain ? item.material.color : { r: 1, g: 1, b: 1 };
        for (let index = 0; index < vertexCount; index++) {
          const offset = index * 3;
          colors[offset] = c.r;
          colors[offset + 1] = c.g;
          colors[offset + 2] = c.b;
        }
        geometryCopy.setAttribute("color", new Float32BufferAttribute(colors, 3));
      }
      matrix.multiplyMatrices(inverseRoot, item.matrixWorld);
      geometryCopy.applyMatrix4(matrix);
      return geometryCopy;
    });
    const geometry = mergeGeometries(mergedInputs, false);
    if (geometry) {
      const targetMaterial = batchPlain ? vertexColoredMaterialFor(material) : material;
      const mergedMesh = addMesh(node, geometry, targetMaterial, 0, 0, 0, items[0].castShadow);
      mergedMesh.receiveShadow = items[0].receiveShadow;
      mergedMesh.renderOrder = items[0].renderOrder;
      if (isEffect) mergedMesh.userData.effect = true;
      mergedMesh.name = targetMaterial.name || items[0].name;
      for (let item of items) {
        item.removeFromParent();
        if (item.geometry && !item.geometry.userData.shared) item.geometry.dispose();
      }
      for (let tempGeometry of mergedInputs) tempGeometry.dispose();
    }
  }
  const pruneEmptyGroups = (input: Object3D): void => {
    for (let child of [...input.children] as any[]) {
      if (child.isGroup) {
        pruneEmptyGroups(child);
        if (!child.children.length) {
          child.removeFromParent();
        }
      }
    }
  };
  pruneEmptyGroups(node);
  freezeStaticTree(node, false);
  return node;
}
function disposeNode(node: Object3D): void {
  node.traverse((node2: any) => {
    if (node2.isReflector) {
      node2.dispose();
    }
    if (node2.geometry && !node2.geometry.userData.shared) {
      node2.geometry.dispose();
    }
  });
  node.removeFromParent();
}

export {
  addGroup,
  addMesh,
  addBox,
  addPlane,
  addFlatPlane,
  addCylinder,
  addEllipsoid,
  addDisc,
  addRod,
  addTube,
  addLathe,
  addVessel,
  addSurface,
  roundedRectShape,
  addRoundedSlab,
  mergeStatics,
  freezeStaticTree,
  disposeNode,
};
