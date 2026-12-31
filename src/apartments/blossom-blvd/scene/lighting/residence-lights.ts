import { DirectionalLight, HemisphereLight, type Object3D, PCFSoftShadowMap, type Scene, type WebGLRenderer } from "three";
import { createStreetShadowPass } from "./street-shadows.ts";
import { buildStreetscape, createExterior } from "../exterior/streetscape.ts";

export function createLighting(scene: Scene, renderer: WebGLRenderer, lowSpec: boolean) {
  const hemisphere = new HemisphereLight(16317183, 15260110, 1.76);
  const sun = new DirectionalLight(16774631, 1.91);
  const fill = new DirectionalLight(16381421, 0.68);
  const bounce = new DirectionalLight(15266303, 0.53);
  scene.add(hemisphere, sun, sun.target, fill, bounce);
  sun.position.set(-10.9, 12.8, 13.6);
  sun.target.position.set(4.2, 0, 5.6);
  fill.position.set(1, 4, 6);
  bounce.position.set(4, -1, -2);
  sun.castShadow = true;
  const standardShadowSize =
    renderer.capabilities.maxTextureSize >= 4096 && !matchMedia("(pointer:coarse)").matches ? 3072 : 1536;
  Object.assign(sun.shadow.camera, {
    left: -8.9,
    right: 8.9,
    top: 7.7,
    bottom: -7.7,
    near: 0.3,
    far: 40,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -17e-5;
  sun.shadow.normalBias = 0.009;
  sun.shadow.radius = 3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const sky = createExterior(scene);
  let streetscape: Object3D | undefined;
  let renderStreetShadows: ((warm: boolean) => void) | undefined;
  let warm = false;

  function setLowSpec(enabled: boolean) {
    const shadowSize = enabled ? 1024 : standardShadowSize;
    if (sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      renderer.shadowMap.needsUpdate = true;
    }
    if (!enabled && !streetscape) {
      streetscape = buildStreetscape(sky, sky.userData.tint);
      renderStreetShadows = createStreetShadowPass(sky, renderer);
    }
    if (!streetscape) return;
    streetscape.visible = !enabled;
    if (!enabled && renderStreetShadows) renderStreetShadows(warm);
  }

  function setTime(nextWarm: boolean) {
    warm = nextWarm;
    if (streetscape?.visible && renderStreetShadows) renderStreetShadows(warm);
    hemisphere.intensity = warm ? 1 : 1.76;
    hemisphere.color.set(warm ? 16767157 : 16317183);
    sun.color.set(warm ? 16760705 : 16774631);
    sun.intensity = warm ? 3 : 1.91;
    const sunPos: [number, number, number] = warm ? [-16, 7, 12] : [-10.9, 12.8, 13.6];
    sun.position.set(...sunPos);
    fill.color.set(warm ? 16763014 : 16381421);
    const tintRgb: [number, number, number] = warm ? [1.109, 0.71, 0.515] : [1, 1, 1];
    sky.userData.tint.value.setRGB(...tintRgb);
    renderer.shadowMap.needsUpdate = true;
  }

  setLowSpec(lowSpec);
  return { sky, setTime, setLowSpec };
}
