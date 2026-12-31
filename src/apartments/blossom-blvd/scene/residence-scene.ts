import { createSceneReflections } from "./renderer/reflections.ts";
import { createRenderSurface } from "./renderer/render-surface.ts";
import { RenderResolution } from "./renderer/resolution.ts";
import {
  Box3,
  Color,
  MathUtils,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  Ray,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three";
import { furnitureCatalog } from "../../../design/catalog.ts";
import { finishPalettes } from "../../../design/finishes.ts";
import { rotateFloorOffset } from "./coordinates.ts";
import { roomAtPosition } from "./rooms.ts";
import { wallSites } from "./shell.ts";
import { PI, degreesToRadians, clamp, angleDelta, lerp, vec3, walkOffset } from "./math.ts";
import {
  roomViewFor,
  obstaclesForItems,
  isPositionFree,
  slideMove,
  findFreePosition,
  roomStartPose,
  createRoutePlanner,
  type Footprint,
  type Point2D,
  type Pose2D,
  type RoutePlanner,
} from "../design/placement.ts";
import type { LayoutDesign, LayoutItem } from "../design/default-layouts.ts";
import type { GraphicsPreset } from "../../../viewer/graphics-settings.ts";
import { createSunShadowPass } from "./lighting/solar-shadows.ts";
import { windowUniforms, applyWindowVisibility } from "./lighting/window-visibility.ts";
import { loadSceneAssets, setTextureAnisotropy } from "./materials/textures.ts";
import { addGroup, addBox, addDisc, disposeNode } from "./geometry/primitives.ts";
import { loadLightFields, updateLightUniforms, bakeFurnitureField } from "./lighting/indirect-light.ts";
import { createLighting } from "./lighting/residence-lights.ts";
import { applySurfaceShaders } from "./lighting/ambient-occlusion.ts";
import {
  buildResidence,
  defaultCameraAngle,
  defaultCameraTilt,
  buildCutawayFinish,
  buildPlanSection,
  fitPlanCamera,
} from "./residence/building.ts";
import { buildKitchen, buildBathroom } from "./residence/fixtures.ts";
import { chooseLookTarget } from "./visitor/navigation.ts";
import { createVisitor } from "./visitor/model.ts";
import { buildFurniture } from "./furniture/models.ts";

const indicatorEdgeLightMaterial = new MeshBasicMaterial({
  color: "#fffdf5",
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const indicatorEdgeAccentMaterial = new MeshBasicMaterial({
  color: "#216653",
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
class ResidenceViewer {
  canvas: HTMLCanvasElement;
  graphicsPreset: GraphicsPreset;
  surface: any;
  renderer: any;
  scene: Scene;
  camera: PerspectiveCamera;
  planCamera: OrthographicCamera;
  activeCamera!: PerspectiveCamera | OrthographicCamera;
  mode: string;
  orbit: number;
  range: number;
  zoom: number;
  planX: number;
  planZ: number;
  mapScale: number;
  tilted: boolean;
  lowWalls: boolean;
  angle: number;
  elevation: number;
  lastMode: string;
  keys: Set<string>;
  joy: { x: number; y: number };
  route: Point2D[];
  speed: { x: number; z: number };
  dirty: boolean;
  moving: boolean;
  ready: boolean;
  selected: string | null;
  warm: boolean;
  roomRevision: number;
  nodes: Map<string, any>;
  agentActive: boolean;
  ray: Raycaster;
  pointerNdc: Vector2;
  scale: number;
  mapHeight: number;
  resolution: RenderResolution;
  onChange: (viewer: ResidenceViewer) => void;
  fail: () => void;
  reduced: boolean;
  lighting: any;
  shell: any;
  cutFinish: any;
  stage: any;
  decor: any;
  avatar: any;
  marker: any;
  solar: any;
  mirrorEye!: Vector3;
  reflections: any;
  player!: Pose2D;
  design!: LayoutDesign;
  obstacles: Footprint[] = [];
  routeTo!: RoutePlanner;
  viewportWidth = 1;
  viewportHeight = 1;
  shadowsDirty = false;
  planesDirty = false;
  specularDirty = false;
  settleAt = 0;
  guide: any = null;
  comparing = false;
  capturing = false;
  inMirror = false;
  viewPitch: number | undefined = undefined;
  idleClock = 0;
  lastInteractAt = 0;
  wasMovingRender = false;
  phase = 0;
  eyeHeight = 0;
  occlusionLine?: Ray;
  bedRay?: Ray;
  vertical?: Vector3;
  bedBox?: Box3;
  indicator: any = null;

  constructor(canvas: HTMLCanvasElement, graphicsPreset: GraphicsPreset) {
    this.canvas = canvas;
    this.graphicsPreset = graphicsPreset;
    setTextureAnisotropy(this.lowSpec);
    this.surface = createRenderSurface(canvas, this.lowSpec);
    this.renderer = this.surface.renderer;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(66, 1, 0.028, 225);
    this.camera.rotation.order = "YXZ";
    this.planCamera = new OrthographicCamera(-8, 8, 8, -8, 0.1, 90);
    this.planCamera.up.set(0, 0, -1);
    this.scene.background = new Color("#edeae3");
    this.mode = "first";
    this.orbit = 0.391;
    this.range = 4.104;
    this.zoom = 1;
    this.planX = 5.12;
    this.planZ = 5.7;
    this.mapScale = 1;
    this.tilted = false;
    this.lowWalls = false;
    this.angle = defaultCameraAngle;
    this.elevation = defaultCameraTilt;
    this.lastMode = "first";
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.route = [];
    this.speed = { x: 0, z: 0 };
    this.dirty = true;
    this.moving = false;
    this.ready = false;
    this.selected = null;
    this.warm = false;
    this.roomRevision = 0;
    this.nodes = new Map();
    this.agentActive = false;
    this.ray = new Raycaster();
    this.pointerNdc = new Vector2();
    this.scale = 1;
    this.mapHeight = 15;
    this.resolution = new RenderResolution();
    this.onChange = () => {};
    this.fail = () => {};
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  async start(layout: LayoutDesign) {
    const chooseGazeTarget = (input: any, input2: any, input3: boolean) =>
      this.reduced ? null : chooseLookTarget(input, this.design.items, input2, input3);
    const [avatar] = await Promise.all([
      createVisitor(this.scene, () => this.obstacles, chooseGazeTarget),
      loadSceneAssets(this.renderer, this.scene),
      loadLightFields(),
    ]);
    this.lighting = createLighting(this.scene, this.renderer, this.lowSpec);
    this.shell = buildResidence(this.scene);
    buildKitchen(this.shell);
    buildBathroom(this.shell);
    this.shell.bakeFirstPersonBatch();
    this.cutFinish = buildCutawayFinish(this.scene, this.shell);
    this.decor = addGroup(this.scene, 0, 0, 0, 0, "Furnishings");
    this.avatar = avatar;
    this.marker = addGroup(this.scene);
    addDisc(
      this.marker,
      new MeshBasicMaterial({ color: "#fffdf5", toneMapped: false }),
      0,
      0.037,
      0,
      0.125,
      0.014,
    ).renderOrder = 61;
    addDisc(
      this.marker,
      new MeshBasicMaterial({ color: "#216653", toneMapped: false }),
      0,
      0.034,
      0,
      0.144,
      0.006,
    ).renderOrder = 60;
    this.marker.visible = false;
    applySurfaceShaders(this.scene);
    this.solar = createSunShadowPass(this);
    this.mirrorEye = new Vector3();
    this.reflections = createSceneReflections(this, windowUniforms.throughGlass);
    this.player = { x: 4.466, z: 5.395, yaw: 1.904, pitch: -0.149, face: 1.904 + PI };
    this.updateDesign(layout);
    this.resize();
    this.teleport("living");
    this.sync();
    this.surface.resize(
      this.viewportWidth * this.resolution.baseScale,
      this.viewportHeight * this.resolution.baseScale,
    );
    await this.surface.prepare(this.scene, this.activeCamera);
    this.ready = true;
    this.render();
  }
  resize() {
    this.viewportWidth = Math.max(1, this.canvas.clientWidth);
    this.viewportHeight = Math.max(1, this.canvas.clientHeight);
    this.resolution.resize(
      this.viewportWidth,
      this.viewportHeight,
      window.devicePixelRatio,
      matchMedia("(pointer:coarse)").matches,
      this.lowSpec,
    );
    this.dirty = true;
  }
  get lowSpec() {
    return this.graphicsPreset === "low";
  }
  setGraphicsPreset(preset: GraphicsPreset) {
    if (preset === this.graphicsPreset) return;
    this.graphicsPreset = preset;
    setTextureAnisotropy(this.lowSpec);
    this.surface.quality = !this.lowSpec;
    this.lighting.setLowSpec(this.lowSpec);
    this.reflections.setLowSpec(this.lowSpec);
    this.shadowsDirty = true;
    this.planesDirty = true;
    this.settleAt = 0;
    this.resize();
  }
  stop() {
    this.keys.clear();
    this.joy = { x: 0, y: 0 };
    this.speed = { x: 0, z: 0 };
    this.cancelPath();
  }
  cancelPath() {
    this.route = [];
    this.guide = null;
    if (this.marker) {
      this.marker.visible = false;
      this.dirty = true;
    }
  }
  updateDesign(layout: LayoutDesign) {
    this.resolution.resetFrameClock();
    const finishPalette = finishPalettes[layout.palette];
    this.shell.wall.color.set(layout.paint || finishPalette.wall);
    this.design = layout;
    const uniqueValues = new Set(this.nodes.keys());
    for (let item of layout.items) {
      const style = item.style || layout.palette;
      const id = item.id;
      let value = this.nodes.get(id);
      const sig = item.kind + "|" + (item.color || "") + "|" + style + "|" + (item.image || "");
      uniqueValues.delete(id);
      if (!value || value.sig !== sig) {
        if (value) {
          disposeNode(value.g);
        }
        const green = buildFurniture(this.decor, item, finishPalettes[style]);
        applySurfaceShaders(green);
        this.nodes.set(id, (value = { g: green, sig }));
      }
      this.transform(item);
    }
    for (let uniqueValue of uniqueValues) {
      disposeNode(this.nodes.get(uniqueValue).g);
      this.nodes.delete(uniqueValue);
    }
    this.shadowsDirty = this.specularDirty = true;
    this.refreshPaths();
    this.select(this.selected && this.nodes.has(this.selected) ? this.selected : null);
    this.mark(true);
  }
  refreshPaths() {
    this.cancelPath();
    this.obstacles = obstaclesForItems(this.design.items);
    this.routeTo = createRoutePlanner(this.obstacles);
    const { x, z } = this.player;
    if (!isPositionFree(this.obstacles, x, z)) {
      if (this.mode === "first" && this.inMirror && !this.comparing) {
        const mirror = this.shell.mirrors.find((mirror2: any) => {
          const value2 = mirror2.worldToLocal(this.mirrorEye.set(x, 1.5, z));
          return value2.z > 0 && value2.z < 2.2 && Math.abs(value2.x) < 0.36;
        });
        if (mirror && this.faceMirror(mirror, true)) return;
      }
      const value =
        findFreePosition(this.obstacles, x, z, roomAtPosition(x, z)) ||
        findFreePosition(this.obstacles, x, z, null, 12);
      if (value) {
        Object.assign(this.player, value);
      }
    }
  }
  transform(item: LayoutItem, preview = false) {
    const value = this.nodes.get(item.id);
    if (value) {
      value.item = item;
      value.box = null;
      const updateShadows = !preview || !this.lowSpec;
      if (updateShadows) this.shadowsDirty = this.planesDirty = true;
      value.g.position.set(item.x, item.y || 0, item.z);
      value.g.rotation.y = item.a;
      value.g.scale.setScalar(item.scale);
      value.g.matrixAutoUpdate = false;
      value.g.updateMatrix();
      value.host = furnitureCatalog[item.kind].wall ? this.shell.host(item.x, item.z, item.a) : null;
      value.g.updateMatrixWorld(true);
      if (this.selected === item.id) {
        this.select(item.id);
      }
      this.mark(updateShadows);
    }
  }
  mark(visitorMoved = false) {
    this.dirty = true;
    if (visitorMoved) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }
  setWarm(warm: boolean) {
    this.resolution.resetFrameClock();
    this.warm = warm;
    this.lighting.setTime(warm);
    this.mark(true);
  }
  teleport(roomId: string) {
    const value = roomStartPose(this.obstacles, roomId);
    return value
      ? (this.resolution.resetFrameClock(),
        this.stop(),
        Object.assign(this.player, value),
        roomId === "living" &&
          this.viewportWidth / this.viewportHeight < 1 &&
          ((this.player.yaw = 1.804),
          (this.player.pitch = -0.212),
          (this.player.face = this.player.yaw + PI)),
        (this.orbit = 0.391),
        (this.range = 4.104),
        (this.zoom = this.lens(roomId)),
        this.mode !== "plan" && this.poseVisitor(0, 0.65),
        this.mark(true),
        true)
      : false;
  }
  lens(roomId: string) {
    const offset = this.viewportWidth / this.viewportHeight;
    return lerp(1, roomViewFor(this.obstacles, roomId).lens || 1, MathUtils.smoothstep(offset, 0.91, 1.48));
  }
  get room() {
    return roomAtPosition(this.player.x, this.player.z);
  }
  get walker() {
    return this.mode === "third" || this.tilted;
  }
  poseVisitor(distance: number, deltaTime: number) {
    const offset = this.mode === "first";
    const player = this.player;
    if (offset) {
      player.face = player.yaw + PI;
    }
    this.viewPitch = offset ? player.pitch : void 0;
    return this.avatar.pose(player, distance, deltaTime, this.viewPitch);
  }
  center() {
    this.mapScale = 1;
    this.planX = 5.12;
    this.planZ = 5.71;
    this.angle = defaultCameraAngle;
    this.elevation = defaultCameraTilt;
    this.mark(true);
  }
  tilt(tilted: boolean) {
    if (this.mode === "plan") {
      this.center();
      this.tilted = tilted;
      this.lowWalls = false;
      if (tilted) {
        this.poseVisitor(0, 0.65);
      }
    }
  }
  setMode(mode: string) {
    this.resolution.resetFrameClock();
    this.keys.clear();
    this.joy = { x: 0, y: 0 };
    this.speed = { x: 0, z: 0 };
    if (this.mode !== "plan") {
      this.lastMode = this.mode;
    }
    this.tilted = false;
    if (mode === "plan") {
      this.center();
    }
    this.mode = mode;
    this.inMirror = false;
    this.agentActive = false;
    this.idleClock = 0;
    if (mode !== "plan") {
      this.poseVisitor(0, 0.5);
    }
    this.select(this.selected);
    this.mark(true);
  }
  zoomBy(input: number) {
    if (this.mode === "third") {
      this.range = clamp(this.range * input, 2.33, 8.95);
    } else {
      if (this.mode === "first") {
        this.zoom = clamp(this.zoom / input, 0.85, 2.37);
      } else {
        this.mapScale = clamp(this.mapScale / input, 0.76, 3.7);
      }
    }
    this.lastInteractAt = performance.now();
    this.dirty = true;
  }
  look(offsetX: number, input: number, input2 = false) {
    const offset = 2.04 / Math.max(435, Math.min(1080, this.viewportHeight));
    if (this.mode === "plan")
      if (this.tilted && !input2) {
        this.angle -= offsetX * offset * 1.38;
        this.elevation = clamp(this.elevation + input * offset, 0.571, 1.326);
      } else {
        const offset2 = this.mapHeight / this.viewportHeight;
        const [component, component2] = this.tilted
          ? rotateFloorOffset(offsetX, input / Math.sin(this.elevation), this.angle)
          : [offsetX, input];
        this.planX = clamp(this.planX - component * offset2, 0.1, 10.24);
        this.planZ = clamp(this.planZ - component2 * offset2, 0.1, 11.41);
      }
    else {
      const value = this.mode === "first" ? offset / this.zoom : -offset * 1.34;
      this.player.yaw += offsetX * value;
      if (this.mode === "third") {
        this.orbit = clamp(this.orbit - input * value, 0.37, 1.285);
      } else {
        this.player.pitch = clamp(this.player.pitch + input * value, -1.275, 1.17);
      }
    }
    this.lastInteractAt = performance.now();
    this.dirty = true;
  }
  walkTo(targetX: number, targetZ: number) {
    const value = findFreePosition(this.obstacles, targetX, targetZ, null, 1.31);
    if (!value) return false;
    const route = this.routeTo(this.player, value);
    return route
      ? (this.stop(),
        (this.route = route),
        this.marker.position.set(value.x, 0, value.z),
        (this.marker.visible = true),
        (this.dirty = true),
        true)
      : false;
  }
  eyeLevel(input: number, input2: number) {
    if (this.eyeHeight) return this.eyeHeight;
    const smoothstep = MathUtils.smoothstep;
    let amount = 0;
    for (let mirror of this.shell.mirrors) {
      const value = mirror.worldToLocal(this.mirrorEye.set(input, 1.5, input2));
      const offset = smoothstep(value.z, -0.33, 0.195) * (1 - smoothstep(value.z, 1.05, 2.52));
      amount = Math.max(amount, offset * (1 - smoothstep(Math.abs(value.x), 0.39, 1.32)));
    }
    return lerp(1.401, 1.589, amount);
  }
  faceMirror(input: any, input2 = false) {
    const worldPosition = input.getWorldPosition(new Vector3());
    const worldDirection = input.getWorldDirection(new Vector3());
    const yaw = Math.atan2(worldDirection.x, worldDirection.z);
    const offset = this.viewportWidth / this.viewportHeight < 0.82;
    const entries = offset
      ? [1.14, 1.08, 1.32, 1.52, 1.81, 2.06, 0.945, 0.835, 0.74, 0.62, 0.546]
      : [0.945, 1.08, 0.835, 0.74, 0.62, 0.546, 1.31, 1.52, 1.81, 2.06];
    for (let entry of entries) {
      const x = worldPosition.x + entry * worldDirection.x;
      const z = worldPosition.z + entry * worldDirection.z;
      if (!isPositionFree(this.obstacles, x, z)) continue;
      const pitch = clamp(Math.atan2(worldPosition.y - this.eyeLevel(x, z) - 0.021, entry), -0.17, 0.09);
      const zoom = offset ? 0.91 + 0.57 * Math.max(0, entry - 1.14) : 1.046;
      if (input2) {
        this.stop();
        Object.assign(this.player, { x, z, yaw, pitch, face: yaw + PI });
        this.zoom = zoom;
        this.setMode("first");
      } else {
        if (!this.walkTo(x, z)) continue;
        this.guide = { x, z, yaw, pitch, zoom, glass: worldPosition };
      }
      return true;
    }
    return false;
  }
  walkRoom(id: string) {
    const options = roomStartPose(this.obstacles, id);
    return !options || !this.walkTo(options.x, options.z)
      ? false
      : ((this.guide = { ...options, id, zoom: this.lens(id) }), true);
  }
  steerTo(targetYaw: number, targetPitch: number, deltaTime: number) {
    const player = this.player;
    const yawError = angleDelta(player.yaw, targetYaw);
    const blend = 1 - Math.exp(-deltaTime * 5.45);
    player.yaw += clamp(yawError * blend, -deltaTime * 2.52, deltaTime * 2.52);
    player.pitch = lerp(player.pitch, targetPitch, blend);
    this.dirty = true;
    return Math.abs(yawError);
  }
  tick(deltaTime: number) {
    if (!this.ready) return;
    deltaTime = Math.min(0.062, Math.max(0, deltaTime));
    const player = this.player;
    const keys = this.keys;
    const isKeyDown = (code: string) => (keys.has(code) ? 1 : 0);
    const turnInput =
      isKeyDown("ArrowLeft") - isKeyDown("ArrowRight") + isKeyDown("KeyQ") - isKeyDown("KeyE");
    const strafeInput = isKeyDown("KeyD") - isKeyDown("KeyA") + this.joy.x;
    const walkInput =
      isKeyDown("KeyS") - isKeyDown("KeyW") - isKeyDown("ArrowUp") + isKeyDown("ArrowDown") + this.joy.y;
    const hasManualMovement = strafeInput || walkInput;
    let distanceMoved = 0;
    const startX = player.x;
    const startZ = player.z;
    if (turnInput || strafeInput || walkInput) {
      this.cancelPath();
    }
    if (turnInput) {
      if (this.tilted) {
        this.angle += deltaTime * turnInput * 1.593;
      } else {
        player.yaw += deltaTime * turnInput * 1.593;
      }
      this.dirty = true;
    }
    const maxSpeed = isKeyDown("ShiftLeft") || isKeyDown("ShiftRight") ? 2.65 : 1.51;
    if (hasManualMovement || Math.hypot(this.speed.x, this.speed.z) > 0.012) {
      const angle = this.mode === "plan" ? (this.tilted ? this.angle : 0) : player.yaw;
      let [targetSpeedX, targetSpeedZ] = walkOffset(strafeInput, walkInput, angle, maxSpeed);
      if (this.walker && hasManualMovement && !this.reduced) {
        const testPosition = { x: player.x, z: player.z };
        const targetHeading =
          slideMove(this.obstacles, testPosition, targetSpeedX * deltaTime, targetSpeedZ * deltaTime) > 1e-4
            ? Math.atan2(testPosition.x - player.x, testPosition.z - player.z)
            : Math.atan2(targetSpeedX, targetSpeedZ);
        const headingError = angleDelta(player.face, targetHeading);
        const turnSpeedFactor = 1 - 0.788 * MathUtils.smoothstep(Math.abs(headingError), 0.395, 1.87);
        targetSpeedX *= turnSpeedFactor;
        targetSpeedZ *= turnSpeedFactor;
        player.face += clamp(headingError, -deltaTime * 7.03, deltaTime * 7.03);
        if (Math.abs(headingError) > 0.001) {
          this.mark(true);
        }
      }
      const velocityBlend = this.reduced ? 1 : 1 - Math.exp(-deltaTime * (hasManualMovement ? 14 : 26));
      this.speed.x = lerp(this.speed.x, targetSpeedX, velocityBlend);
      this.speed.z = lerp(this.speed.z, targetSpeedZ, velocityBlend);
      distanceMoved = slideMove(this.obstacles, player, this.speed.x * deltaTime, this.speed.z * deltaTime);
    } else if (this.route.length) {
      const waypoint = this.route[0];
      const waypointDeltaX = waypoint.x - player.x;
      const waypointDeltaZ = waypoint.z - player.z;
      const waypointDistance = Math.hypot(waypointDeltaX, waypointDeltaZ);
      let routeSpeed = Math.min(1.47, Math.max(0.4, waypointDistance * 5.7));
      if (this.guide && this.mode !== "plan") {
        const nextWaypoint = this.route[1] || waypoint;
        const cornerBlend = clamp(1 - waypointDistance / 0.79, 0, 1);
        const cornerLookAhead =
          (cornerBlend * 0.35) /
          Math.max(0.35, Math.hypot(nextWaypoint.x - waypoint.x, nextWaypoint.z - waypoint.z));
        const pathYaw = Math.atan2(
          -waypointDeltaX - (nextWaypoint.x - waypoint.x) * cornerLookAhead,
          -waypointDeltaZ - (nextWaypoint.z - waypoint.z) * cornerLookAhead,
        );
        const guide = this.guide;
        const destinationDistance = Math.hypot(guide.x - player.x, guide.z - player.z);
        const arrivalBlend = this.route.length === 1 ? clamp(1 - destinationDistance / 1.03, 0, 1) : 0;
        if (this.mode === "first") {
          this.zoom = lerp(this.zoom, lerp(1, guide.zoom, arrivalBlend), 1 - Math.exp(-deltaTime * 4.1));
        }
        const targetYaw =
          guide.glass && this.route.length === 1
            ? Math.atan2(player.x - guide.glass.x, player.z - guide.glass.z)
            : pathYaw + angleDelta(pathYaw, guide.yaw) * arrivalBlend;
        const yawError = this.steerTo(targetYaw, lerp(-0.109, guide.pitch, arrivalBlend), deltaTime);
        routeSpeed *= clamp(1.51 - yawError * 0.56, 0.235, 1);
      }
      if (this.walker && !this.reduced) {
        const headingError = Math.abs(angleDelta(player.face, Math.atan2(waypointDeltaX, waypointDeltaZ)));
        routeSpeed *= 1 - 0.907 * MathUtils.smoothstep(headingError, 0.41, 1.62);
      }
      const stepFraction = Math.min(1, (deltaTime * routeSpeed) / Math.max(1e-5, waypointDistance));
      distanceMoved = slideMove(
        this.obstacles,
        player,
        waypointDeltaX * stepFraction,
        waypointDeltaZ * stepFraction,
      );
      if (waypointDistance < 0.023 || stepFraction >= 1) {
        player.x = waypoint.x;
        player.z = waypoint.z;
        this.route.shift();
        if (!this.route.length) {
          this.marker.visible = false;
          this.dirty = true;
        }
      } else {
        if (deltaTime > 0.001 && distanceMoved < 1e-5) {
          this.cancelPath();
        }
      }
      if (!this.guide && this.mode === "first" && waypointDistance > 0.21) {
        const pathHeading = Math.atan2(-waypointDeltaX, -waypointDeltaZ);
        player.yaw += clamp(angleDelta(player.yaw, pathHeading), -2.44 * deltaTime, 2.44 * deltaTime);
        player.pitch = lerp(player.pitch, -0.122, 1 - Math.exp(-deltaTime * 2.3));
      }
    }
    if (this.guide && !this.route.length) {
      const { yaw, pitch } = this.guide;
      if (this.mode === "first") {
        this.zoom = lerp(this.zoom, this.guide.zoom, 1 - Math.exp(-deltaTime * 5));
      }
      const cameraAligned = this.mode === "plan" || this.steerTo(yaw, pitch, deltaTime) < 0.015;
      if (this.mode === "third") {
        player.face += clamp(angleDelta(player.face, yaw + PI), -deltaTime * 6.23, deltaTime * 6.23);
      }
      if (cameraAligned && (this.mode !== "third" || Math.abs(angleDelta(player.face, yaw + PI)) < 0.03)) {
        this.guide = null;
      }
    }
    if (distanceMoved > 1e-5) {
      const toAngle = Math.atan2(player.x - startX, player.z - startZ);
      if (!this.walker || !hasManualMovement || this.reduced) {
        player.face += clamp(angleDelta(player.face, toAngle), -deltaTime * 7.12, deltaTime * 7.12);
      }
      if (this.tilted) {
        player.yaw = player.face + PI;
      }
      this.mark(this.walker);
    }
    if (this.mode === "first") {
      player.face = player.yaw + PI;
    }
    if (this.walker || this.mode === "first") {
      const visitorVisible = this.walker || this.inMirror;
      this.idleClock = (this.idleClock || 0) + deltaTime;
      const animateIdle =
        visitorVisible && !this.reduced && !this.lowSpec && this.idleClock >= (this.tilted ? 1 / 12 : 1 / 24);
      if (this.dirty || this.agentActive || distanceMoved || animateIdle) {
        const wasAnimating = this.agentActive || distanceMoved;
        this.agentActive =
          this.poseVisitor(distanceMoved, Math.min(0.094, wasAnimating ? deltaTime : this.idleClock)) &&
          visitorVisible;
        this.idleClock = 0;
        if (this.agentActive || wasAnimating || animateIdle) {
          this.mark(this.walker && (this.agentActive || !!wasAnimating));
        }
      }
    }
    const recentInteract = !!(this.lastInteractAt && performance.now() - this.lastInteractAt < 120);
    this.moving = !!(distanceMoved > 1e-5 || turnInput || this.agentActive || this.route.length || recentInteract);
    if (!this.moving && this.wasMovingRender) {
      this.dirty = true;
    }
    if (this.dirty || this.reflections.settling || this.resolution.shouldRestore()) {
      this.render();
    } else if (this.settleAt && performance.now() > this.settleAt) {
      this.surface.refine(this.scene, this.activeCamera, this.phase++);
      if (this.phase === this.surface.passes) this.settleAt = 0;
    }
  }
  sync() {
    const player = this.player;
    const mode = this.mode;
    const aspectRatio = this.viewportWidth / this.viewportHeight;
    (this.scene.background as Color).set(this.tilted ? "#edece5" : mode === "plan" ? "#cfd3cd" : "#edeae3");
    if (this.tilted && !this.stage) {
      this.stage = buildPlanSection(this.scene, this.shell);
    }
    if (this.stage) {
      this.stage.visible = this.tilted;
    }
    this.avatar.root.visible = this.walker && !this.comparing;
    if (this.walker || mode === "first") {
      const visitor = this.avatar.root;
      const firstPerson = mode === "first";
      if (
        visitor.position.x !== player.x ||
        visitor.position.z !== player.z ||
        visitor.rotation.y !== (firstPerson ? player.yaw + PI : player.face) ||
        (firstPerson && this.viewPitch !== player.pitch)
      ) {
        this.poseVisitor(0, 0.65);
      }
    }
    const showArchitecture = mode !== "plan" || this.tilted;
    this.scene.userData.architecture = showArchitecture;
    this.scene.userData.warm = this.warm;
    const usesRoomLighting = updateLightUniforms(
      showArchitecture,
      this.warm,
      this.tilted ? 2 : mode === "third" ? 1 : 0,
      this.avatar,
      this.lowSpec,
      this.moving && !this.capturing && !this.comparing,
    );
    if (showArchitecture) {
      this.solar.sync(this.shadowsDirty);
      if (this.shadowsDirty) {
        if (!this.lowSpec) bakeFurnitureField(this.nodes);
        this.shadowsDirty = false;
        this.roomRevision++;
      }
    }
    const camera = mode === "plan" ? this.planCamera : this.camera;
    this.activeCamera = camera;
    if (this.tilted) fitPlanCamera(this, camera);
    else if (mode === "plan") {
      const planCam = this.planCamera;
      planCam.up.set(0, 0, -1);
      const floorPlanPadding = this.viewportHeight < 660 ? 1.41 : 1.34;
      const mapHeight = Math.max(11.96 * floorPlanPadding, 11.75 / aspectRatio) / this.mapScale;
      this.mapHeight = mapHeight;
      planCam.top = mapHeight * 0.5;
      planCam.bottom = -planCam.top;
      planCam.left = -aspectRatio * mapHeight * 0.5;
      planCam.right = -planCam.left;
      planCam.position.set(this.planX, 24, this.planZ + 0.41 / this.mapScale);
      planCam.lookAt(this.planX, 0, this.planZ + 0.41 / this.mapScale);
    } else {
      const perspCam = this.camera;
      perspCam.aspect = aspectRatio;
      if (mode === "first") {
        perspCam.position.set(player.x, this.eyeLevel(player.x, player.z), player.z);
        const baseFov = clamp((2 * Math.atan(1.23 / aspectRatio)) / degreesToRadians, 53, 77);
        perspCam.fov = clamp(baseFov / this.zoom, 28, 93);
        const pitchBlend = MathUtils.smoothstep(Math.abs(player.pitch), 0.225, 0.834);
        const pitchOffset = -player.pitch * (1 - pitchBlend);
        perspCam.rotation.set(player.pitch + pitchOffset, player.yaw, 0, "YXZ");
        perspCam.setViewOffset(
          this.viewportWidth,
          this.viewportHeight,
          0,
          (this.viewportHeight * 0.5 * Math.tan(pitchOffset)) / Math.tan(perspCam.fov * degreesToRadians * 0.5),
          this.viewportWidth,
          this.viewportHeight,
        );
      } else {
        if (perspCam.view?.enabled) {
          perspCam.clearViewOffset();
        }
        perspCam.fov = clamp(51 * Math.sqrt(1.57 / aspectRatio), 41, 78);
        const orbitDistance = this.range * Math.cos(this.orbit);
        const targetInset = Math.min(0.889, orbitDistance * 0.242);
        const sinAngle = Math.sin(player.yaw);
        const cosAngle = Math.cos(player.yaw);
        const shoulderOffset =
          0.353 *
          MathUtils.smoothstep(aspectRatio, 0.81, 1.45) *
          MathUtils.smoothstep(orbitDistance, 1.26, 2.85);
        perspCam.position.set(
          player.x + sinAngle * (orbitDistance - targetInset) + cosAngle * shoulderOffset,
          0.756 + this.range * Math.sin(this.orbit),
          player.z + cosAngle * (orbitDistance - targetInset) - sinAngle * shoulderOffset,
        );
        const targetDistance = orbitDistance - targetInset;
        const topAngle = Math.atan2(perspCam.position.y - 1.845, targetDistance);
        const bottomAngle = Math.atan2(perspCam.position.y + 0.032, targetDistance);
        perspCam.fov = Math.max(perspCam.fov, (bottomAngle - topAngle) / (0.874 * degreesToRadians));
        const verticalMargin = 0.44 * perspCam.fov * degreesToRadians;
        const orbit = clamp(this.orbit, bottomAngle - verticalMargin, topAngle + verticalMargin);
        perspCam.rotation.set(-orbit, player.yaw, 0, "YXZ");
      }
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const shellVisibilityChanged = this.shell.update(mode, player, camera, this.tilted, this.lowWalls);
    this.cutFinish.userData.sync(mode === "third" || (this.tilted && this.lowWalls), mode === "third");
    applyWindowVisibility(this.lighting.sky, mode, this.shell.glazing);
    if (this.tilted) {
      this.stage.userData.sync(this.lowWalls);
    }
    let visibilityChanged = shellVisibilityChanged;
    for (let node of this.nodes.values()) {
      const wall = furnitureCatalog[node.item.kind].wall;
      let visible = true;
      if (wall && mode !== "first") {
        const item = node.item;
        visible = (mode !== "plan" || this.tilted) && !!node.host?.visible;
        if (
          visible &&
          Math.sin(item.a) * (camera.position.x - item.x) + Math.cos(item.a) * (camera.position.z - item.z) <
            0
        ) {
          visible = false;
        }
      }
      if (mode === "third" && !wall && this.blocksCamera(node, camera)) {
        visible = false;
      }
      if (visible !== node.g.visible) {
        node.g.visible = visible;
        visibilityChanged = true;
      }
    }
    if (usesRoomLighting) {
      this.renderer.shadowMap.needsUpdate = false;
    } else {
      if (visibilityChanged) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
  }
  blocksCamera(input: any, node: any) {
    if (!["cabinet", "green", "lighting", "bed"].includes(furnitureCatalog[input.item.kind].form))
      return false;
    const offset = node.position.x - this.player.x;
    const offset2 = node.position.z - this.player.z;
    const offset3 = input.item.x - this.player.x;
    const offset4 = input.item.z - this.player.z;
    const offset5 = (offset * offset3 + offset2 * offset4) / (offset * offset + offset2 * offset2);
    if (
      offset5 < 0.06 ||
      offset5 > 1.09 ||
      node.position.y * offset5 + 0.715 * (1 - offset5) > 1.97 ||
      (input.box || (input.box = new Box3().setFromObject(input.g)),
      this.occlusionLine || (this.occlusionLine = new Ray()),
      this.occlusionLine.origin.set(this.player.x, 0.93, this.player.z),
      this.occlusionLine.direction.copy(node.position).sub(this.occlusionLine.origin).normalize(),
      !this.occlusionLine.intersectsBox(input.box))
    )
      return false;
    if (furnitureCatalog[input.item.kind].form === "bed") {
      const { a: angle, scale } = input.item;
      const value = (this.bedRay ??= new Ray());
      const value2 = (this.vertical ??= new Vector3(0, 1, 0));
      value.origin
        .copy(this.occlusionLine.origin)
        .sub(input.g.position)
        .applyAxisAngle(value2, -angle)
        .divideScalar(scale);
      value.direction.copy(this.occlusionLine.direction).applyAxisAngle(value2, -angle);
      const value3 = (this.bedBox ??= new Box3());
      const offset6 = furnitureCatalog[input.item.kind].w * 0.5;
      const offset7 = (input.box.max.y - input.g.position.y) / scale;
      for (let [component, component2, component3] of [
        [-1.085, -0.917, offset7],
        [-0.92, -0.43, Math.min(offset7, 1.115)],
        [-0.43, 1.079, 0.745],
      ]) {
        value3.min.set(-offset6, 0.145, component);
        value3.max.set(offset6, component3, component2);
        if (value.intersectsBox(value3)) return true;
      }
      return false;
    }
    return true;
  }
  render(scale?: number, singleSample = false) {
    this.sync();
    if (scale === undefined) {
      const adaptiveResolution =
        this.scene.userData.architecture && !this.selected && !this.comparing && !this.capturing;
      scale = this.resolution.scaleForFrame(this.activeCamera, adaptiveResolution, this.moving);
    } else {
      this.resolution.resetAdaptation();
    }
    this.surface.resize(this.viewportWidth * scale, this.viewportHeight * scale, singleSample);
    this.surface.draw(
      this.scene,
      this.activeCamera,
      () => {
        this.reflections.sync(this.activeCamera, this.mode !== "plan" || this.tilted);
        this.inMirror = false;
      },
      this.tilted && !this.lowWalls ? this.avatar.root : null,
      singleSample,
    );
    this.phase = 0;
    const canRefine =
      this.scene.userData.architecture &&
      this.surface.quality &&
      !this.capturing &&
      !this.comparing &&
      !this.resolution.isDownscaled;
    this.settleAt =
      canRefine && (this.reduced || (!this.walker && !this.inMirror)) ? performance.now() + 166 : 0;
    this.wasMovingRender = !!(this.moving && !this.capturing && !this.comparing);
    this.dirty = false;
    this.onChange(this);
  }
  point(x: number, z: number, y = 0.076): [number, number] {
    const projected = vec3(x, y, z).project(this.activeCamera);
    return [((projected.x + 1) * this.viewportWidth) / 2, ((1 - projected.y) * this.viewportHeight) / 2];
  }
  pointer(clientX: number, clientY: number) {
    const bounds = this.canvas.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((clientY - bounds.top) / bounds.height) * 2,
    );
    this.ray.near = this.activeCamera.near;
    this.ray.setFromCamera(this.pointerNdc, this.activeCamera);
    return this.ray.ray;
  }
  floorAt(clientX: number, clientY: number, height = 0) {
    groundPlane.constant = -height;
    const intersection = this.pointer(clientX, clientY).intersectPlane(groundPlane, vec3(0, 0, 0));
    return !intersection || intersection.distanceTo(this.activeCamera.position) > 45
      ? null
      : { x: intersection.x, z: intersection.z };
  }
  wallAt(clientX: number, clientY: number, item: LayoutItem) {
    const [wallSite, wallSite2, wallSite3] = wallSites[item.site!];
    const value = vec3(Math.sin(wallSite3), 0, Math.cos(wallSite3));
    const value2 = new Plane().setFromNormalAndCoplanarPoint(value, vec3(wallSite, 0, wallSite2));
    const value3 = this.pointer(clientX, clientY).intersectPlane(value2, vec3(0, 0, 0));
    return value3
      ? {
          offset: (value3.x - wallSite) * Math.cos(wallSite3) - (value3.z - wallSite2) * Math.sin(wallSite3),
          y: value3.y,
        }
      : null;
  }
  pick(clientX: number, clientY: number) {
    this.pointer(clientX, clientY);
    const intersections = this.ray.intersectObjects(
      this.tilted ? [this.decor, this.shell.base, this.stage] : [this.decor, this.shell.base],
      true,
    );
    for (let intersection of intersections) {
      let object: any = intersection.object;
      if (object.userData.effect || object.material?.transparent || object.isReflector) continue;
      let id: string | null = null;
      let value = true;
      for (; object; ) {
        if (!object.visible) {
          value = false;
          break;
        }
        if (object.userData.item) {
          id = object.userData.item;
        }
        object = object.parent;
      }
      if (value)
        return {
          id,
          point: intersection.point,
          object: intersection.object,
          normal: intersection.face?.normal?.clone().transformDirection(intersection.object.matrixWorld),
        };
    }
    return null;
  }
  select(selected: string | null, input = false) {
    this.selected = selected;
    if (this.indicator) {
      disposeNode(this.indicator);
      this.indicator = null;
    }
    const value = selected ? this.nodes.get(selected) : undefined;
    if (value) {
      if (this.mode === "first" && !input && !furnitureCatalog[value.item.kind].wall) {
        this.dirty = true;
        return;
      }
      const item = value.item;
      const value2 = furnitureCatalog[item.kind];
      const parent = (this.indicator = addGroup(this.scene, item.x, item.y || 0.024, item.z, item.a));
      const value3 = !!value2.wall && this.mode !== "plan";
      if (!value3) {
        parent.position.y = 0.028;
      }
      const offset = value2.w * item.scale * 0.5 + 0.034;
      const offset2 = ((value3 ? value2.h : value2.d) ?? 0) * item.scale * 0.5 + 0.03;
      const value4 = value2.form === "desk" ? ((value2.d ?? 0) - 0.592) * 0.5 : 0;
      const group = addGroup(parent, 0, 0, value3 ? 0.036 : value4);
      if (!value3) {
        group.rotation.x = PI / 2;
      }
      const callback = (material: any, x2: number, y: number, width: number, height: number, renderOrder: number) => {
        const box = addBox(group, material, x2, y, 0.003, width, height, 0.002);
        box.castShadow = false;
        box.renderOrder = renderOrder;
      };
      for (let value5 of [-1, 1])
        for (let value6 of [-1, 1]) {
          const value7 = Math.min(0.132, offset * 0.55, offset2 * 0.55);
          callback(
            indicatorEdgeLightMaterial,
            value5 * (offset - value7 / 2),
            value6 * offset2,
            value7 + 0.02,
            0.025,
            64,
          );
          callback(
            indicatorEdgeLightMaterial,
            value5 * offset,
            value6 * (offset2 - value7 / 2),
            0.025,
            value7 + 0.02,
            64,
          );
          callback(
            indicatorEdgeAccentMaterial,
            value5 * (offset - value7 / 2),
            value6 * offset2,
            value7 + 0.011,
            0.014,
            65,
          );
          callback(
            indicatorEdgeAccentMaterial,
            value5 * offset,
            value6 * (offset2 - value7 / 2),
            0.014,
            value7 + 0.011,
            65,
          );
        }
      indicatorEdgeAccentMaterial.color.set(input ? "#af4635" : "#23614f");
    }
    this.dirty = true;
  }
  snapshot(width = 2200, aspectRatio = 0.938) {
    const indicator = this.indicator;
    const visible = indicator?.visible;
    const visible2 = this.marker.visible;
    const quality = width >= 1e3 && this.surface.quality && (this.mode !== "plan" || this.tilted);
    const matches = matchMedia("(pointer:coarse)").matches;
    const value = Math.min(matches ? 2160 : quality ? 3840 : 3e3, this.renderer.capabilities.maxTextureSize);
    const value2 = matches ? 315e4 : quality ? 9216e3 : 56e5;
    const value3 = Math.min(
      Math.min(width, value) / this.viewportWidth,
      value / this.viewportHeight,
      Math.sqrt(value2 / (this.viewportWidth * this.viewportHeight)),
    );
    this.capturing = true;
    try {
      if (indicator) {
        indicator.visible = false;
      }
      this.marker.visible = false;
      this.render(value3, quality);
      return this.canvas.toDataURL("image/jpeg", aspectRatio);
    } finally {
      this.capturing = false;
      if (indicator) {
        indicator.visible = visible;
      }
      this.marker.visible = visible2;
      this.mark();
    }
  }
}

export { ResidenceViewer };
