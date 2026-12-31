import {
  AdditiveBlending,
  type Camera,
  DepthFormat,
  DepthTexture,
  HalfFloatType,
  type Material,
  Matrix4,
  Mesh,
  NeutralToneMapping,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { createGlowPass, createVisitorMask, shadowSampleShift } from "./post-processing.ts";
import {
  ambientOcclusionFragment,
  colorCompositeFragment,
  combineSamplesFragment,
  fullscreenVertex,
} from "./shaders.ts";

const sampleOffsets = [
  [-0.375, -0.125],
  [0.375, 0.125],
  [-0.125, 0.375],
  [0.125, -0.375],
];

export function createRenderSurface(canvas: HTMLCanvasElement, lowSpec = false) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !lowSpec,
    powerPreference: "high-performance",
    alpha: false,
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.966;
  renderer.info.autoReset = false;
  renderer.debug.checkShaderErrors = false;

  const supportsFloatTargets = renderer.extensions.has("EXT_color_buffer_float");
  const maxSamples = supportsFloatTargets ? Math.min(2, renderer.capabilities.maxSamples) : 0;
  const colorTarget = new WebGLRenderTarget(1, 1, {
    type: supportsFloatTargets ? HalfFloatType : UnsignedByteType,
    depthBuffer: true,
    samples: maxSamples,
  });
  colorTarget.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
  colorTarget.depthTexture.format = DepthFormat;

  const occlusionTarget = new WebGLRenderTarget(1, 1, { type: UnsignedByteType, depthBuffer: false });
  const screenScene = new Scene();
  const screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const visitorMask = createVisitorMask();
  const uniforms: Record<string, { value: any }> = {
    ...visitorMask.uniforms,
    rgb: { value: colorTarget.texture },
    depth: { value: colorTarget.depthTexture },
    inv: { value: new Matrix4() },
    resolution: { value: new Vector2() },
    ao: { value: occlusionTarget.texture },
    persp: { value: 1 },
    interior: { value: 0 },
    evening: { value: 0 },
    glow: { value: null as Texture | null },
  };
  const glow = createGlowPass(uniforms.rgb);
  uniforms.glow.value = glow.texture;
  const ambientOcclusion = new ShaderMaterial({
    uniforms: {
      sampleShift: shadowSampleShift,
      depth: uniforms.depth,
      inv: uniforms.inv,
      resolution: uniforms.resolution,
      persp: uniforms.persp,
      interior: uniforms.interior,
    },
    vertexShader: fullscreenVertex,
    fragmentShader: ambientOcclusionFragment,
  });
  const composite = new ShaderMaterial({
    uniforms,
    vertexShader: fullscreenVertex,
    fragmentShader: colorCompositeFragment,
  });
  const accumulationTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const accumulate = new ShaderMaterial({
    uniforms,
    vertexShader: fullscreenVertex,
    fragmentShader: composite.fragmentShader,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const combineSamples = new ShaderMaterial({
    vertexShader: fullscreenVertex,
    uniforms: { total: { value: accumulationTarget.texture } },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fragmentShader: combineSamplesFragment,
  });
  const screenQuad = new Mesh(new PlaneGeometry(2, 2), ambientOcclusion);
  screenScene.add(screenQuad);

  let width = 0;
  let height = 0;
  let usePostProcessing = supportsFloatTargets && !lowSpec;
  const savedProjection = new Matrix4();

  function resize(requestedWidth: number, requestedHeight: number, singleSample = false) {
    const nextWidth = Math.max(2, Math.round(requestedWidth));
    const nextHeight = Math.max(2, Math.round(requestedHeight));
    const samples = singleSample ? 0 : maxSamples;
    if (width === nextWidth && height === nextHeight && samples === colorTarget.samples) return;

    if (samples !== colorTarget.samples) {
      colorTarget.dispose();
      colorTarget.samples = samples;
    }
    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    if (!usePostProcessing) return;
    colorTarget.setSize(width, height);
    occlusionTarget.setSize(Math.max(2, Math.ceil(width / 2)), Math.max(2, Math.ceil(height / 2)));
    glow.resize(width, height);
    uniforms.resolution.value.set(width, height);
  }

  async function prepare(scene: Scene, camera: Camera) {
    if (!renderer.extensions.has("KHR_parallel_shader_compile")) return;
    const previousTarget = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(usePostProcessing ? colorTarget : null);
      await renderer.compileAsync(scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
  }

  function renderPass(material: Material, target: WebGLRenderTarget | null) {
    screenQuad.material = material as ShaderMaterial;
    renderer.setRenderTarget(target);
    renderer.render(screenScene, screenCamera);
  }

  function renderSceneLayers(scene: Scene, camera: Camera) {
    uniforms.inv.value.copy(camera.projectionMatrixInverse);
    renderer.setRenderTarget(colorTarget);
    renderer.render(scene, camera);
    renderPass(ambientOcclusion, occlusionTarget);
    if (uniforms.interior.value) glow.filter(renderPass);
  }

  function refine(scene: Scene, camera: Camera, sampleIndex: number) {
    if (!usePostProcessing || !uniforms.interior.value) return;
    const [offsetX, offsetY] = sampleOffsets[sampleIndex];
    const projection = camera.projectionMatrix;
    savedProjection.copy(projection);
    const previousAutoClear = renderer.autoClear;
    try {
      if (sampleIndex === 0 && (accumulationTarget.width !== width || accumulationTarget.height !== height)) {
        accumulationTarget.setSize(width, height);
      }
      const offsetIndex = (camera as OrthographicCamera).isOrthographicCamera ? 12 : 8;
      projection.elements[offsetIndex] += (offsetX * 2) / width;
      projection.elements[offsetIndex + 1] += (offsetY * 2) / height;
      camera.projectionMatrixInverse.copy(projection).invert();
      shadowSampleShift.value = sampleIndex * 0.25;
      renderSceneLayers(scene, camera);
      renderer.autoClear = sampleIndex === 0;
      renderPass(accumulate, accumulationTarget);
      if (sampleIndex === sampleOffsets.length - 1) renderPass(combineSamples, null);
    } finally {
      renderer.autoClear = previousAutoClear;
      renderer.setRenderTarget(null);
      shadowSampleShift.value = 0;
      projection.copy(savedProjection);
      camera.projectionMatrixInverse.copy(projection).invert();
    }
  }

  function draw(
    scene: Scene,
    camera: Camera,
    beforeDraw?: () => void,
    visitor: Object3D | null = null,
    refineImmediately = false,
  ) {
    renderer.info.reset();
    if (beforeDraw) beforeDraw();
    if (!usePostProcessing) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }

    uniforms.interior.value = scene.userData.architecture ? 1 : 0;
    uniforms.evening.value = scene.userData.warm ? 1 : 0;
    uniforms.persp.value = (camera as any).isPerspectiveCamera ? 1 : 0;
    visitorMask.capture(renderer, scene, camera, visitor);
    if (refineImmediately && uniforms.interior.value) {
      for (let index = 0; index < sampleOffsets.length; index++) refine(scene, camera, index);
    } else {
      renderSceneLayers(scene, camera);
      renderPass(composite, null);
    }
  }

  return {
    renderer,
    resize,
    draw,
    refine,
    prepare,
    passes: sampleOffsets.length,
    get quality() {
      return usePostProcessing;
    },
    set quality(enabled) {
      const nextQuality = supportsFloatTargets && enabled;
      if (nextQuality === usePostProcessing) return;
      usePostProcessing = nextQuality;
      width = 0;
      height = 0;
      if (!nextQuality) {
        colorTarget.dispose();
        occlusionTarget.dispose();
        accumulationTarget.dispose();
        glow.resize(1, 1);
      }
    },
  };
}
