import {
  BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { storageOpening } from "../inventory/compartments.ts";
import { onSurface } from "../maps/belongings.ts";
import type { Belonging, Compartment, MapFurnitureItem } from "../maps/schema.ts";
import { readGraphicsPreset } from "../viewer/graphics-settings.ts";
import { addBelongings } from "./belonging-mesh.ts";
import { ApartmentModels } from "./detailed-models.ts";

/** Project only this compartment onto a local floor. The model cache keys placements by identity. */
export function storageContents(piece: MapFurnitureItem, space: Compartment, proposed?: Belonging[]) {
  const before = piece.belongings ?? [];
  const placements = before.flatMap((current, index) => {
    const next = proposed?.[index] ?? current;
    if (!onSurface(current, space.id) && !onSurface(next, space.id)) return [];
    return [{ current, next, model: { ...current, location: "top" as const } }];
  });
  return {
    piece: { ...piece, modelId: undefined, belongings: placements.map(entry => entry.model) },
    select(after: boolean) {
      return placements.flatMap(({ current, next, model }) => {
        const item = after ? next : current;
        if (!onSurface(item, space.id)) return [];
        model.x = item.x;
        model.z = item.z;
        model.angle = item.angle;
        return [model];
      });
    },
  };
}

export function mountStorageScene(
  canvas: HTMLCanvasElement, mapId: string, piece: MapFurnitureItem,
  proposed: Belonging[] | undefined, notify: (message: string) => void,
) {
  const low = readGraphicsPreset() === "low";
  const renderer = new WebGLRenderer({ canvas, antialias: !low, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5));
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.0001, 100);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minZoom = 0.55;
  orbit.maxZoom = 12;
  orbit.maxPolarAngle = Math.PI / 2;
  orbit.minAzimuthAngle = -Math.PI / 2;
  orbit.maxAzimuthAngle = Math.PI / 2;
  const sun = new DirectionalLight(0xfff3e0, 2.1);
  sun.position.set(3, 5, 4);
  scene.add(new HemisphereLight(0xfffdf5, 0xc3b9ab, 1.8), sun);
  const shell = new Group(), things = new Group();
  things.userData.furnitureId = piece.id;
  scene.add(shell, things);
  const box = new BoxGeometry();
  const materials = ["#d6b68e", "#ae835b", "#785637", "#48554f"].map(color =>
    new MeshStandardMaterial({ color, roughness: 0.72 }));
  function panel(material: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const mesh = new Mesh(box, materials[material]);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    shell.add(mesh);
  }

  let space: Compartment;
  let contents: ReturnType<typeof storageContents>;
  let models: ApartmentModels;
  let after = false;
  let disposeItems: (() => void) | undefined;
  let frame: number | undefined;
  function draw() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      renderer.render(scene, camera);
    });
  }
  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const radius = Math.hypot(space.width, space.depth, space.height) * 0.58;
    camera.top = radius / Math.min(aspect, 1);
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    draw();
  }
  function reset() {
    const front = storageOpening(space) === "front";
    camera.zoom = 1;
    orbit.target.set(0, space.height / 2, 0);
    camera.position.set(2, front ? 3 : 9, front ? 9 : 5).add(orbit.target);
    orbit.update();
    resize();
  }
  function refresh() {
    disposeItems?.();
    things.clear();
    disposeItems = addBelongings(things, contents.select(after), 0, 0, models);
    draw();
  }
  function show(next: Compartment, proposedLayout: boolean) {
    after = proposedLayout;
    if (space !== next) {
      space = next;
      shell.clear();
      const { width: w, depth: d, height: h } = space;
      const t = Math.min(0.016, w / 20, d / 16, h / 5);
      // Panels sit outside the usable measurements. The open face looks toward +Z.
      panel(0, 0, -t / 2, 0, w + 2 * t, t, d + 2 * t);
      panel(1, 0, h / 2, -(d + t) / 2, w + 2 * t, h, t);
      for (const side of [-1, 1]) panel(0, side * (w + t) / 2, h / 2, 0, t, h, d);
      if (storageOpening(space) === "top") {
        panel(1, 0, h / 2, (d + t) / 2, w + 2 * t, h, t);
        panel(3, 0, h / 2, d / 2 + 2 * t, w * 0.38, t * 0.65, t);
        for (const side of [-1, 1]) panel(3, side * w * 0.16, h / 2, d / 2 + 1.25 * t, t / 2, t / 2, t);
      } else {
        for (const side of [-1, 1]) panel(2, side * (w + t) / 2, h / 2, (d + t) / 2, t, h, t);
        panel(1, 0, -t / 2, (d + t) / 2, w + 2 * t, t, t);
      }
      models?.dispose();
      contents = storageContents(piece, space, proposed);
      models = new ApartmentModels();
      notify("");
      void models.load(mapId, [contents.piece], refresh, () => notify("Some models are shown as simple shapes."));
      reset();
    }
    refresh();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  orbit.addEventListener("change", draw);
  return { show, reset, dispose() {
    observer.disconnect();
    orbit.dispose();
    if (frame !== undefined) cancelAnimationFrame(frame);
    disposeItems?.();
    models?.dispose();
    box.dispose();
    for (const material of materials) material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  } };
}
