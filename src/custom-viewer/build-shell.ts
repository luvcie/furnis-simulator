import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
} from "three";
import { finishPalettes } from "../design/finishes.ts";
import {
  computeMapBounds,
  partitionWallSpans,
  wallBasis,
  type MapBounds,
} from "../maps/geometry.ts";
import type { ApartmentMap, FloorMaterial } from "../maps/schema.ts";

export interface CustomShellBuild {
  root: Group;
  wallsGroup: Group;
  ceilingGroup: Group;
  floorsGroup: Group;
  bounds: MapBounds;
  wallMaterial: MeshStandardMaterial;
  dispose: () => void;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createProceduralFloorTexture(kind: FloorMaterial): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const rand = seededRand(kind === "oak" ? 41 : kind === "tile" ? 97 : kind === "concrete" ? 131 : 211);

  if (kind === "oak") {
    ctx.fillStyle = "#c9b394";
    ctx.fillRect(0, 0, 512, 512);
    const cols = 8;
    const plankW = 512 / cols;
    for (let c = 0; c < cols; c++) {
      const x = c * plankW;
      const splitY = Math.floor(rand() * 340 + 80);
      const segs = [
        [0, splitY],
        [splitY, 512],
      ];
      for (const [y0, y1] of segs) {
        const tone = 185 + Math.floor(rand() * 26);
        const r = Math.min(255, tone + 16);
        const g = Math.min(255, tone - 2);
        const b = Math.max(0, tone - 28);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y0, plankW, y1 - y0);
        // Subtle wood grain lines
        ctx.fillStyle = "rgba(105, 76, 46, 0.09)";
        for (let k = 0; k < 12; k++) {
          ctx.fillRect(x + rand() * plankW, y0, 1 + rand() * 1.5, y1 - y0);
        }
        // Plank seams
        ctx.fillStyle = "rgba(74, 54, 34, 0.35)";
        ctx.fillRect(x, y0, 1.4, y1 - y0);
        ctx.fillRect(x, y0, plankW, 1.4);
      }
    }
  } else if (kind === "tile") {
    ctx.fillStyle = "#c5c2ba";
    ctx.fillRect(0, 0, 512, 512);
    const grid = 4;
    const cell = 512 / grid;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const shade = 224 + Math.floor(rand() * 14);
        ctx.fillStyle = `rgb(${shade},${shade - 1},${shade - 5})`;
        ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
      }
    }
  } else if (kind === "concrete") {
    ctx.fillStyle = "#c8c5be";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2400; i++) {
      const shade = 175 + Math.floor(rand() * 44);
      ctx.fillStyle = `rgba(${shade},${shade - 1},${shade - 4},0.16)`;
      ctx.fillRect(rand() * 512, rand() * 512, 4 + rand() * 18, 4 + rand() * 18);
    }
  } else {
    ctx.fillStyle = "#d5cec1";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? "rgba(120,108,92,0.08)" : "rgba(255,252,245,0.08)";
      ctx.fillRect(0, y, 512, 2);
    }
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.12)" : "rgba(90,82,72,0.1)";
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Compile any ApartmentMap (including arbitrary angled walls, doors, windows, and rooms)
 * into a crisp procedural 3D architectural shell.
 */
export function buildCustomApartmentShell(map: ApartmentMap): CustomShellBuild {
  const root = new Group();
  root.name = "CustomApartment";
  const floorsGroup = new Group();
  floorsGroup.name = "Floors";
  const wallsGroup = new Group();
  wallsGroup.name = "Walls";
  const ceilingGroup = new Group();
  ceilingGroup.name = "Ceiling";
  root.add(floorsGroup, wallsGroup, ceilingGroup);

  const bounds = computeMapBounds(map);
  const palette =
    (finishPalettes as Record<string, { wall: string; wood: string }>)[map.palette] ?? finishPalettes.pearl;

  const disposableGeometries: { dispose: () => void }[] = [];
  const disposableMaterials: { dispose: () => void }[] = [];
  const disposableTextures: { dispose: () => void }[] = [];

  const wallMaterial = new MeshStandardMaterial({
    color: new Color(palette.wall),
    roughness: 0.9,
    metalness: 0.0,
  });
  const ceilingMaterial = new MeshStandardMaterial({
    color: new Color("#f8f7f3"),
    roughness: 0.94,
    metalness: 0.0,
  });
  const trimMaterial = new MeshStandardMaterial({
    color: new Color("#fcfbf7"),
    roughness: 0.52,
    metalness: 0.0,
  });
  const frameMaterial = new MeshStandardMaterial({
    color: new Color("#ece9e2"),
    roughness: 0.45,
    metalness: 0.05,
  });
  const glassMaterial = new MeshStandardMaterial({
    color: new Color("#cfe3e8"),
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: DoubleSide,
  });
  disposableMaterials.push(wallMaterial, ceilingMaterial, trimMaterial, frameMaterial, glassMaterial);

  const floorMaterials = new Map<FloorMaterial, MeshStandardMaterial>();
  function getFloorMaterial(kind: FloorMaterial): MeshStandardMaterial {
    let mat = floorMaterials.get(kind);
    if (!mat) {
      const tex = createProceduralFloorTexture(kind);
      disposableTextures.push(tex);
      mat = new MeshStandardMaterial({
        map: tex,
        roughness: kind === "tile" ? 0.38 : kind === "oak" ? 0.58 : kind === "concrete" ? 0.72 : 0.92,
        metalness: 0.0,
      });
      floorMaterials.set(kind, mat);
      disposableMaterials.push(mat);
    }
    return mat;
  }

  // 1. Rooms: floor polygons + matching ceiling slabs
  const h = map.ceilingHeight;
  for (const room of map.rooms) {
    if (room.points.length < 3) continue;
    // Shape in XY where shape.y = -world.z so rotateX(-PI/2) maps (x, -z, 0) -> (x, 0, z)
    const shape = new Shape();
    room.points.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const floorGeo = new ShapeGeometry(shape);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    const uv = floorGeo.attributes.uv;
    const uvScale = room.floor === "oak" ? 2.4 : room.floor === "tile" ? 1.6 : 2.2;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, pos.getX(i) / uvScale, pos.getZ(i) / uvScale);
    }
    disposableGeometries.push(floorGeo);

    const floorMesh = new Mesh(floorGeo, getFloorMaterial(room.floor));
    floorMesh.receiveShadow = true;
    floorMesh.name = `Floor:${room.name}`;
    floorMesh.userData.roomId = room.id;
    floorsGroup.add(floorMesh);

    const ceilGeo = new ShapeGeometry(shape);
    ceilGeo.rotateX(Math.PI / 2);
    ceilGeo.translate(0, h, 0);
    // RotateX(+PI/2) flips Y->Z, so mirror Z sign by building shape with +z instead
    const ceilShape = new Shape();
    room.points.forEach(([x, z], idx) => {
      if (idx === 0) ceilShape.moveTo(x, z);
      else ceilShape.lineTo(x, z);
    });
    ceilShape.closePath();
    ceilGeo.dispose();
    const ceilingGeo = new ShapeGeometry(ceilShape);
    ceilingGeo.rotateX(Math.PI / 2);
    ceilingGeo.translate(0, h, 0);
    disposableGeometries.push(ceilingGeo);

    const ceilMesh = new Mesh(ceilingGeo, ceilingMaterial);
    ceilMesh.receiveShadow = false;
    ceilingGroup.add(ceilMesh);
  }

  // Fallback floor slab if user drew walls that haven't formed a closed room yet
  if (map.rooms.length === 0) {
    const slabGeo = new BoxGeometry(bounds.width + 1.2, 0.08, bounds.depth + 1.2);
    disposableGeometries.push(slabGeo);
    const slab = new Mesh(slabGeo, getFloorMaterial("oak"));
    slab.position.set(bounds.centerX, -0.04, bounds.centerZ);
    slab.receiveShadow = true;
    floorsGroup.add(slab);
  }

  // Subtle exterior ground surround
  const groundGeo = new BoxGeometry(bounds.width + 36, 0.2, bounds.depth + 36);
  const groundMat = new MeshStandardMaterial({ color: "#dfe3da", roughness: 0.96 });
  disposableGeometries.push(groundGeo);
  disposableMaterials.push(groundMat);
  const ground = new Mesh(groundGeo, groundMat);
  ground.position.set(bounds.centerX, -0.13, bounds.centerZ);
  ground.receiveShadow = true;
  floorsGroup.add(ground);

  // 2. Walls (supports arbitrary angles!) + openings (doors & windows) + baseboards + casings
  const jointCorners = new Map<string, { x: number; z: number; radius: number }>();

  for (const wall of map.walls) {
    const { len, tx, tz } = wallBasis(wall);
    if (len < 0.04) continue;
    const rotY = -Math.atan2(tz, tx);
    const wallGroup = new Group();
    wallGroup.position.set(wall.x1, 0, wall.z1);
    wallGroup.rotation.y = rotY;
    wallGroup.userData.wallId = wall.id;
    wallsGroup.add(wallGroup);

    // Record corners so angled joints fill cleanly without a V-notch gap
    for (const [cx, cz] of [
      [wall.x1, wall.z1],
      [wall.x2, wall.z2],
    ]) {
      const key = `${Math.round(cx * 50)}:${Math.round(cz * 50)}`;
      const prev = jointCorners.get(key);
      const r = wall.thickness * 0.5;
      if (!prev || r > prev.radius) {
        jointCorners.set(key, { x: cx, z: cz, radius: r });
      }
    }

    const { solids, openings } = partitionWallSpans(wall, map.openings);
    const t = wall.thickness;

    // Solid full-height wall segments + baseboards
    for (const [s, e] of solids) {
      const segLen = e - s;
      if (segLen < 0.01) continue;
      const mid = (s + e) * 0.5;
      addPart(wallGroup, wallMaterial, segLen, h, t, mid, h * 0.5, 0, true, disposableGeometries);
      // Baseboards on both faces
      addPart(wallGroup, trimMaterial, segLen, 0.11, t + 0.018, mid, 0.055, 0, false, disposableGeometries);
    }

    // Openings: header lintels, window sills, jambs, mullions, and glass
    for (const { opening, start, end } of openings) {
      const opW = end - start;
      const mid = (start + end) * 0.5;
      const sill = opening.kind === "window" ? opening.sillHeight : 0;
      const head = Math.min(h, sill + opening.height);

      // Header lintel above opening
      const lintelH = h - head;
      if (lintelH > 0.02) {
        addPart(wallGroup, wallMaterial, opW, lintelH, t, mid, head + lintelH * 0.5, 0, true, disposableGeometries);
      }

      if (opening.kind === "window") {
        // Sill wall below window
        if (sill > 0.02) {
          addPart(wallGroup, wallMaterial, opW, sill, t, mid, sill * 0.5, 0, true, disposableGeometries);
          addPart(wallGroup, trimMaterial, opW, 0.11, t + 0.018, mid, 0.055, 0, false, disposableGeometries);
        }
        // Window sill ledge
        addPart(wallGroup, trimMaterial, opW + 0.04, 0.032, t + 0.06, mid, sill + 0.016, 0, false, disposableGeometries);
        // Outer window frame (head, left, right)
        const frameT = 0.04;
        addPart(wallGroup, frameMaterial, opW, frameT, t * 0.72, mid, head - frameT * 0.5, 0, false, disposableGeometries);
        addPart(wallGroup, frameMaterial, frameT, opening.height, t * 0.72, start + frameT * 0.5, sill + opening.height * 0.5, 0, false, disposableGeometries);
        addPart(wallGroup, frameMaterial, frameT, opening.height, t * 0.72, end - frameT * 0.5, sill + opening.height * 0.5, 0, false, disposableGeometries);

        // Mullions for multi-pane windows
        const panels = Math.max(1, opening.panels ?? 2);
        for (let p = 1; p < panels; p++) {
          const mx = start + (opW * p) / panels;
          addPart(wallGroup, frameMaterial, 0.03, opening.height, t * 0.58, mx, sill + opening.height * 0.5, 0, false, disposableGeometries);
        }

        // Subtle glass pane
        addPart(wallGroup, glassMaterial, opW - 0.04, Math.max(0.1, opening.height - 0.06), 0.012, mid, sill + opening.height * 0.5, 0, false, disposableGeometries);
      } else {
        // Doorway casing (left jamb, right jamb, head trim)
        const jambW = 0.035;
        const jambD = t + 0.024;
        addPart(wallGroup, trimMaterial, jambW, head, jambD, start + jambW * 0.5, head * 0.5, 0, false, disposableGeometries);
        addPart(wallGroup, trimMaterial, jambW, head, jambD, end - jambW * 0.5, head * 0.5, 0, false, disposableGeometries);
        addPart(wallGroup, trimMaterial, opW + 0.04, 0.04, jambD, mid, head - 0.02, 0, false, disposableGeometries);
      }
    }
  }

  // Fill corner joints smoothly (crucial for angled walls!)
  for (const joint of jointCorners.values()) {
    const colGeo = new CylinderGeometry(joint.radius, joint.radius, h, 14);
    disposableGeometries.push(colGeo);
    const col = new Mesh(colGeo, wallMaterial);
    col.position.set(joint.x, h * 0.5, joint.z);
    col.castShadow = true;
    col.receiveShadow = true;
    wallsGroup.add(col);
  }

  return {
    root,
    wallsGroup,
    ceilingGroup,
    floorsGroup,
    bounds,
    wallMaterial,
    dispose() {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}

function addPart(
  parent: Group,
  material: MeshStandardMaterial,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  shadow: boolean,
  disposables: { dispose: () => void }[],
) {
  const geo = new BoxGeometry(w, h, d);
  disposables.push(geo);
  const mesh = new Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
