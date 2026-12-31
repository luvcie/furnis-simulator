import {
  type Camera,
  DepthTexture,
  HalfFloatType,
  type Material,
  MeshDepthMaterial,
  type Object3D,
  OrthographicCamera,
  type Scene,
  type Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { fullscreenVertex, glowBlurFragment, glowExtractFragment } from "./shaders.ts";

export const shadowSampleShift = { value: 0 };

export function createGlowPass(color: { value: Texture | null }) {
  const glowTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const blurTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const samplePx = { value: new Vector2() };
  const stride = { value: new Vector2() };
  const blurSource: { value: Texture | null } = { value: null };
  const materialOptions = {
    vertexShader: fullscreenVertex,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  };
  const extractHighlights = new ShaderMaterial({
    ...materialOptions,
    uniforms: { image: color, samplePx },
    fragmentShader: glowExtractFragment,
  });
  const blur = new ShaderMaterial({
    ...materialOptions,
    uniforms: { image: blurSource, stride },
    fragmentShader: glowBlurFragment,
  });
  let blurRadius = 1;

  return {
    texture: glowTarget.texture,
    resize(width: number, height: number) {
      const quarterWidth = Math.ceil(width / 4);
      const quarterHeight = Math.ceil(height / 4);
      glowTarget.setSize(quarterWidth, quarterHeight);
      blurTarget.setSize(quarterWidth, quarterHeight);
      samplePx.value.set(0.25 / quarterWidth, 0.25 / quarterHeight);
      blurRadius = Math.max(0.56, Math.min(width, height) / 955);
    },
    filter(renderPass: (material: Material, target: WebGLRenderTarget | null) => void) {
      renderPass(extractHighlights, glowTarget);
      blurSource.value = glowTarget.texture;
      stride.value.set(blurRadius / glowTarget.width, 0);
      renderPass(blur, blurTarget);
      blurSource.value = blurTarget.texture;
      stride.value.set(0, blurRadius / glowTarget.height);
      renderPass(blur, glowTarget);
    },
  };
}

export function createVisitorMask() {
  const resolution = 224;
  const span = 2.26;
  const target = new WebGLRenderTarget(resolution, resolution);
  target.depthTexture = new DepthTexture(resolution, resolution, UnsignedIntType);
  const maskCamera = new OrthographicCamera();
  const visitorInCamera = new Vector3();
  const depthMaterial = new MeshDepthMaterial();
  const uniforms = {
    visitorDepth: { value: target.depthTexture },
    visitorUV: { value: new Vector4() },
    behindWalls: { value: 0 },
  };
  let maskedVisitor: Object3D | null = null;

  function capture(renderer: WebGLRenderer, scene: Scene, camera: Camera, visitor: Object3D | null) {
    uniforms.behindWalls.value = 0;
    if (!visitor?.visible || !(camera as OrthographicCamera).isOrthographicCamera) return;
    const ortho = camera as OrthographicCamera;

    if (maskedVisitor !== visitor) {
      visitor.traverse((node: any) => {
        if (node.isMesh && !node.userData.effect) node.layers.enable(8);
      });
      maskedVisitor = visitor;
    }

    maskCamera.copy(ortho);
    maskCamera.layers.set(8);
    visitorInCamera.copy(visitor.position);
    visitorInCamera.y += 0.889;
    visitorInCamera.applyMatrix4(ortho.matrixWorldInverse);
    const left = visitorInCamera.x - span / 2;
    const bottom = visitorInCamera.y - span / 2;
    maskCamera.left = left;
    maskCamera.right = left + span;
    maskCamera.top = bottom + span;
    maskCamera.bottom = bottom;
    maskCamera.updateProjectionMatrix();
    uniforms.visitorUV.value.set(
      (ortho.right - ortho.left) / span,
      (ortho.top - ortho.bottom) / span,
      (ortho.left - left) / span,
      (ortho.bottom - bottom) / span,
    );

    const previousMaterial = scene.overrideMaterial;
    const shadowsNeedUpdate = renderer.shadowMap.needsUpdate;
    try {
      renderer.shadowMap.needsUpdate = false;
      scene.overrideMaterial = depthMaterial;
      renderer.setRenderTarget(target);
      renderer.render(scene, maskCamera);
      uniforms.behindWalls.value = 1;
    } finally {
      scene.overrideMaterial = previousMaterial;
      renderer.shadowMap.needsUpdate = shadowsNeedUpdate;
    }
  }

  return { capture, uniforms };
}
