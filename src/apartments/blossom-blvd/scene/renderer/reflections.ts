import {
  Box3,
  CubeCamera,
  Frustum,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Matrix4,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { lightUniforms } from "../lighting/indirect-light.ts";
import { sunShadowUniforms } from "../lighting/solar-shadows.ts";

export const reflectionUniforms: Record<string, { value: any }> = {
  reflectionPass: { value: 0 },
  loungeProbe: { value: null },
  galleyProbe: { value: null },
  floorMirror: { value: null },
  floorBasis: { value: new Matrix4() },
  stoneMirror: { value: null },
  stoneBasis: { value: new Matrix4() },
  steelMirror: { value: null },
  steelBasis: { value: new Matrix4() },
  wetRange: { value: 0 },
};
export const outsideBoost = { value: 1 };

function createOrthographicCapture(reflector: any) {
  const target = reflector.getRenderTarget();
  const reflectedCamera = new OrthographicCamera();
  const planePosition = new Vector3();
  const planeNormal = new Vector3();
  const viewDirection = new Vector3();
  const plane = new Plane();
  const clipPlane = new Vector4();
  const clipCorner = new Vector4();

  return (renderer: any, scene: any, camera: any): boolean => {
    reflector.updateMatrixWorld();
    planeNormal.set(0, 0, 1).transformDirection(reflector.matrixWorld);
    planePosition.setFromMatrixPosition(reflector.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(planeNormal, planePosition);
    const distance = plane.distanceToPoint(camera.position);
    camera.getWorldDirection(viewDirection);
    if (viewDirection.dot(planeNormal) > -0.008) return false;

    reflectedCamera.position.copy(camera.position).addScaledVector(planeNormal, -2 * distance);
    reflectedCamera.up.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(planeNormal);
    reflectedCamera.lookAt(viewDirection.reflect(planeNormal).add(reflectedCamera.position));
    reflectedCamera.updateMatrixWorld(true);
    const projection = reflectedCamera.projectionMatrix.copy(camera.projectionMatrix);
    const textureMatrix = reflector.material.uniforms.textureMatrix.value;
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix
      .multiply(projection)
      .multiply(reflectedCamera.matrixWorldInverse)
      .multiply(reflector.matrixWorld);

    plane.applyMatrix4(reflectedCamera.matrixWorldInverse);
    clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    clipCorner
      .set(Math.sign(clipPlane.x), Math.sign(clipPlane.y), 1, 1)
      .applyMatrix4(camera.projectionMatrixInverse);
    clipPlane.multiplyScalar(2 / clipPlane.dot(clipCorner));
    const elements = projection.elements;
    for (let column = 0; column < 4; column++) {
      elements[2 + column * 4] = clipPlane.getComponent(column) - elements[3 + column * 4];
    }
    reflectedCamera.projectionMatrixInverse.copy(projection).invert();

    const previousTarget = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, reflectedCamera);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
    return true;
  };
}

function createPlanarReflection(
  name: string,
  size: number,
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
) {
  const reflector: any = new Reflector(new PlaneGeometry(1, 1), {
    textureWidth: size,
    textureHeight: Math.round(size * 0.68),
    multisample: 0,
    clipBias: 0.0003,
  });
  reflector.position.set(x, y, z);
  reflector.rotation.set(pitch, yaw, 0);
  reflector.updateMatrixWorld();
  const inverseWorld = reflector.matrixWorld.clone().invert();
  const target = reflector.getRenderTarget();
  target.texture.generateMipmaps = true;
  target.texture.minFilter = LinearMipmapLinearFilter;
  const captureOrthographic = createOrthographicCapture(reflector);
  const texture = reflectionUniforms[name + "Mirror"];
  const basis = reflectionUniforms[name + "Basis"];

  return {
    hide() {
      texture.value = null;
    },
    draw(renderer: any, scene: any, camera: any) {
      if (camera.isOrthographicCamera) {
        if (!captureOrthographic(renderer, scene, camera)) return;
      } else {
        reflector.onBeforeRender(renderer, scene, camera);
      }
      basis.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(inverseWorld);
    },
    restore() {
      texture.value = target.texture;
    },
  };
}

function createProbe(position: [number, number, number], size: number) {
  const target = new WebGLCubeRenderTarget(size, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const camera = new CubeCamera(0.078, 220, target);
  camera.position.set(...position);
  return { camera, texture: target.texture };
}

function configureWallMirrors(runtime: any): (lowSpec: boolean) => void {
  const localEye = new Vector3();
  const mirrorCamera = new PerspectiveCamera();
  const fallback = new MeshStandardMaterial({ color: "#bfc4c1", metalness: 0.95, roughness: 0.28 });
  const configure: Array<(lowSpec: boolean) => void> = [];
  for (const mirror of runtime.shell.mirrors) {
    const baseRender = mirror.onBeforeRender;
    const reflectionMaterial = mirror.material;
    mirror.geometry.computeBoundingBox();
    const { x: halfWidth, y: halfHeight } = mirror.geometry.boundingBox.max;
    const target = mirror.getRenderTarget();
    const { width, height } = target;
    const previousEye = new Vector3();
    let capturedRevision = -1;
    let capturedWarm = false;
    target.texture.minFilter = LinearMipmapLinearFilter;
    target.texture.generateMipmaps = true;

    mirror.onBeforeRender = function (this: any, renderer: any, scene: any, camera: any) {
      if (runtime.lowSpec) return;
      if (runtime.mode !== "first" || runtime.comparing || camera !== runtime.camera) {
        if (
          runtime.mode === "third" &&
          !runtime.comparing &&
          !runtime.capturing &&
          camera === runtime.camera
        ) {
          if (
            runtime.moving &&
            capturedRevision === runtime.roomRevision &&
            capturedWarm === runtime.warm
          ) {
            return;
          }
          const halfW = Math.max(64, Math.round(width * 0.5));
          const halfH = Math.max(64, Math.round(height * 0.5));
          if (target.width !== halfW || target.height !== halfH) {
            target.setSize(halfW, halfH);
          }
          const prevSimple = lightUniforms.simpleLighting.value;
          const prevSamples = sunShadowUniforms.sunSamples.value;
          try {
            lightUniforms.simpleLighting.value = 1;
            sunShadowUniforms.sunSamples.value = 4;
            baseRender.call(this, renderer, scene, camera);
            capturedWarm = runtime.warm;
            capturedRevision = runtime.roomRevision;
          } finally {
            lightUniforms.simpleLighting.value = prevSimple;
            sunShadowUniforms.sunSamples.value = prevSamples;
          }
          return;
        }
        capturedRevision = -1;
        if (target.width !== width || target.height !== height) {
          target.setSize(width, height);
        }
        return baseRender.call(this, renderer, scene, camera);
      }

      this.worldToLocal(localEye.copy(camera.position));
      if (localEye.z <= 0) return;
      const aligned = Math.abs(localEye.x) < halfWidth + 0.26;
      const projectedSize =
        (halfHeight * camera.projectionMatrix.elements[5] * runtime.canvas.height) / localEye.z;
      let desiredHeight = target.height;
      if (aligned || runtime.capturing) {
        desiredHeight = height;
      } else if (projectedSize > desiredHeight * 0.76 || projectedSize < desiredHeight * 0.31) {
        desiredHeight = height * Math.min(1, Math.max(0.25, Math.ceil((6 * projectedSize) / height) * 0.25));
      }
      if (target.height !== desiredHeight) {
        target.setSize(Math.round((width * desiredHeight) / height), desiredHeight);
        capturedRevision = -1;
      }
      if (
        !aligned &&
        capturedRevision === runtime.roomRevision &&
        capturedWarm === runtime.warm &&
        previousEye.equals(localEye)
      ) {
        return;
      }

      mirrorCamera.matrixWorld.copy(this.matrixWorld).setPosition(camera.position);
      mirrorCamera.far = camera.far;
      mirrorCamera.projectionMatrix.makePerspective(
        localEye.x - halfWidth,
        localEye.x + halfWidth,
        halfHeight - localEye.y,
        -halfHeight - localEye.y,
        localEye.z,
        mirrorCamera.far,
      );
      const avatar = runtime.avatar.root;
      const avatarWasVisible = avatar.visible;
      if (aligned) {
        runtime.inMirror = true;
        avatar.visible = true;
      }
      const prevSimple = lightUniforms.simpleLighting.value;
      const prevSamples = sunShadowUniforms.sunSamples.value;
      try {
        if (runtime.moving && !runtime.capturing) {
          lightUniforms.simpleLighting.value = 1;
          sunShadowUniforms.sunSamples.value = 4;
        }
        baseRender.call(this, renderer, scene, mirrorCamera);
        previousEye.copy(localEye);
        capturedWarm = runtime.warm;
        capturedRevision = aligned ? -1 : runtime.roomRevision;
      } finally {
        lightUniforms.simpleLighting.value = prevSimple;
        sunShadowUniforms.sunSamples.value = prevSamples;
        avatar.visible = avatarWasVisible;
      }
    };
    configure.push((lowSpec: boolean) => {
      mirror.material = lowSpec ? fallback : reflectionMaterial;
      capturedRevision = -1;
    });
  }
  return (lowSpec: boolean) => {
    for (const setMirrorMaterial of configure) setMirrorMaterial(lowSpec);
  };
}

export function createSceneReflections(runtime: any, throughGlass: { value: number }) {
  const setLowSpec = configureWallMirrors(runtime);
  setLowSpec(runtime.lowSpec);
  const { scene, renderer } = runtime;
  if (!renderer.extensions.has("EXT_color_buffer_float"))
    return { setLowSpec, sync(_camera?: any, _enabled?: boolean) {}, settling: false };

  const coarsePointer = matchMedia("(pointer:coarse)").matches;
  const floorSize = coarsePointer ? 256 : 384;
  const stoneSize = coarsePointer ? 256 : 384;
  const steelSize = coarsePointer ? 192 : 256;
  const probeSize = coarsePointer ? 128 : 256;
  const floor = createPlanarReflection("floor", floorSize, 0, 0.003, 0, -Math.PI / 2, 0);
  const stone = createPlanarReflection("stone", stoneSize, 0, 0.935, 0, -Math.PI / 2, 0);
  const steel = createPlanarReflection("steel", steelSize, 4.377, 0, 0, 0, -Math.PI / 2);
  const planes = [floor, stone, steel];
  const probes = [createProbe([2.13, 0.924, 5.72], probeSize), createProbe([3.77, 1.334, 9.907], probeSize)];
  const lastProjection = new Matrix4();
  const lastCameraWorld = new Matrix4();
  const lastAvatarPosition = new Vector3();
  const lastCameraPosition = new Vector3();
  const lastCameraOrientation = new Quaternion();
  const viewFrustum = new Frustum();
  const viewProjection = new Matrix4();
  const kitchenBounds = new Box3(new Vector3(2.25, 0.04, 8.09), new Vector3(4.58, 2.21, 11.25));
  let lastDesign: any = null;
  let lastWarm: boolean | null = null;
  let lastCapture = -Infinity;
  let lastMode = "";
  let lastAvatarYaw = 0;
  let needsSettle = false;
  let reusedFrames = 0;

  function sync(camera: any, enabled: boolean): void {
    reflectionUniforms.reflectionPass.value = 0;
    if (!enabled || runtime.lowSpec) {
      needsSettle = false;
      reusedFrames = 0;
      lastMode = "";
      return;
    }

    const refreshProbes = lastDesign !== runtime.design || lastWarm !== runtime.warm || runtime.specularDirty;
    const avatar = runtime.avatar.root;
    const now = performance.now();
    if (
      !refreshProbes &&
      !runtime.planesDirty &&
      !runtime.comparing &&
      !runtime.capturing &&
      lastMode === runtime.mode &&
      (lastProjection.equals(camera.projectionMatrix) ||
        (camera.isOrthographicCamera &&
          Math.abs(camera.projectionMatrix.elements[5] / lastProjection.elements[5] - 1) < 0.025))
    ) {
      const sameView =
        lastProjection.equals(camera.projectionMatrix) &&
        lastCameraWorld.equals(camera.matrixWorld) &&
        lastAvatarPosition.equals(avatar.position) &&
        lastAvatarYaw === avatar.rotation.y;
      const nearbyView =
        lastCameraPosition.distanceToSquared(camera.position) <
          (camera.isOrthographicCamera ? 0.5 : runtime.moving ? 0.14 : 0.011) &&
        Math.abs(lastCameraOrientation.dot(camera.quaternion)) > (runtime.moving ? 0.985 : 0.99981) &&
        (now - lastCapture < (runtime.moving ? 160 : 72) || (reusedFrames < (runtime.moving ? 8 : 2) && now - lastCapture < 310));
      if (
        (sameView && now - lastCapture < 325 && (!runtime.agentActive || !avatar.visible)) ||
        (!sameView && nearbyView)
      ) {
        needsSettle = !sameView;
        if (needsSettle) reusedFrames++;
        reflectionUniforms.reflectionPass.value = 1;
        return;
      }
    }

    needsSettle = false;
    reusedFrames = 0;
    runtime.planesDirty = false;
    lastCameraPosition.copy(camera.position);
    lastCameraOrientation.copy(camera.quaternion);
    lastCapture = runtime.comparing ? -Infinity : now;
    lastMode = runtime.mode;
    lastProjection.copy(camera.projectionMatrix);
    lastCameraWorld.copy(camera.matrixWorld);
    lastAvatarPosition.copy(avatar.position);
    lastAvatarYaw = avatar.rotation.y;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(viewProjection);
    const seesKitchen =
      viewFrustum.intersectsBox(kitchenBounds) &&
      (camera.isOrthographicCamera || (camera.position.x < 4.36 && camera.position.z > 5.0));
    const seesSteel = camera.isOrthographicCamera ? camera.matrixWorld.elements[8] < -0.04 : true;
    const captureKitchenPlanes = seesKitchen && (!runtime.moving || runtime.capturing || runtime.comparing);
    if (seesKitchen && !captureKitchenPlanes) {
      needsSettle = true;
    }

    const { indicator, marker } = runtime;
    const markerWasVisible = marker.visible;
    const indicatorWasVisible = indicator?.visible;
    const avatarWasVisible = avatar.visible;
    const toggledVisibility: any[] = [];
    const previouslyThroughGlass = throughGlass.value;
    const shadowsNeedUpdate = renderer.shadowMap.needsUpdate;

    function setCaptureVisibility(object: any, visible: boolean): void {
      if (object && object.visible !== visible) {
        toggledVisibility.push(object);
        object.visible = visible;
      }
    }

    if (runtime.mode !== "first") {
      setCaptureVisibility(runtime.lighting.sky, true);
      setCaptureVisibility(runtime.shell.canopy, true);
      setCaptureVisibility(runtime.stage, false);
      setCaptureVisibility(runtime.cutFinish, false);
      setCaptureVisibility(runtime.shell.footings, false);
      for (const { g } of runtime.shell.cuts) setCaptureVisibility(g, true);
      for (const { g } of runtime.nodes.values()) setCaptureVisibility(g, true);
      throughGlass.value = 0;
    }
    renderer.shadowMap.needsUpdate = false;
    marker.visible = false;
    if (indicator) indicator.visible = false;

    const previousSimpleLighting = lightUniforms.simpleLighting.value;
    const previousSunSamples = sunShadowUniforms.sunSamples.value;
    try {
      for (const plane of planes) plane.hide();
      if (refreshProbes) {
        reflectionUniforms.loungeProbe.value = null;
        reflectionUniforms.galleyProbe.value = null;
        outsideBoost.value = 2.72;
        avatar.visible = false;
        for (const probe of probes) probe.camera.update(renderer, scene);
        avatar.visible = avatarWasVisible;
        lastDesign = runtime.design;
        lastWarm = runtime.warm;
        runtime.specularDirty = false;
      }
      reflectionUniforms.loungeProbe.value = probes[0].texture;
      reflectionUniforms.galleyProbe.value = probes[1].texture;
      lightUniforms.simpleLighting.value = 1;
      sunShadowUniforms.sunSamples.value = 4;
      outsideBoost.value = 2.752;
      floor.draw(renderer, scene, camera);
      if (captureKitchenPlanes) {
        outsideBoost.value = 2.4;
        stone.draw(renderer, scene, camera);
        outsideBoost.value = 1.84;
        if (seesSteel) steel.draw(renderer, scene, camera);
      }
      for (const plane of planes) plane.restore();
      reflectionUniforms.wetRange.value = captureKitchenPlanes && seesSteel ? 1 : 0;
      reflectionUniforms.reflectionPass.value = 1;
    } finally {
      lightUniforms.simpleLighting.value = previousSimpleLighting;
      sunShadowUniforms.sunSamples.value = previousSunSamples;
      avatar.visible = avatarWasVisible;
      for (const object of toggledVisibility) object.visible = !object.visible;
      renderer.shadowMap.needsUpdate = shadowsNeedUpdate;
      throughGlass.value = previouslyThroughGlass;
      marker.visible = markerWasVisible;
      if (indicator) indicator.visible = indicatorWasVisible;
      outsideBoost.value = 1;
    }
  }

  return {
    setLowSpec,
    sync,
    get settling() {
      return needsSettle && performance.now() - lastCapture >= 78;
    },
  };
}
