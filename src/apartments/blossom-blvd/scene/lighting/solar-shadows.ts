import { shadowSampleShift } from "../renderer/post-processing.ts";
import {
  DepthTexture,
  DoubleSide,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  type Object3D,
  OrthographicCamera,
  RedFormat,
  Scene,
  type Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  WebGLRenderTarget,
} from "three";
import { bakeLampField } from "./lamp-field.ts";

const sunShadowUniforms: Record<string, { value: any }> = {
  sampleShift: shadowSampleShift,
  sunDirection: { value: new Vector3() },
  sunBasis: { value: new Matrix4() },
  sunOcclusion: { value: null as DepthTexture | null },
  walkerOcclusion: { value: null as DepthTexture | null },
  walkerAnchor: { value: new Vector3() },
  sunFilter: { value: new Vector2() },
  sunSamples: { value: 16 },
  walkerOn: { value: 0 },
};
function attachSunShadowUniforms(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, sunShadowUniforms);
}
const sunShadowWidth = 16.8;
const sunShadowHeight = 10.5;
const sunShadowFar = 26;
const walkerBodyWidth = 2.52;
const daySunDirection = new Vector3(-0.73, 0.555, 1).normalize();
const warmSunDirection = new Vector3(-1, 0.326, 0.395).normalize();
const sunDirectionFor = (warm: boolean) => (warm ? warmSunDirection : daySunDirection);
const sunTarget = new Vector3(5.146, 1.37, 5.712);
function createShadowTarget(width: number, height: number) {
  const target = new WebGLRenderTarget(width, height, {
    format: RedFormat,
    depthBuffer: true,
    generateMipmaps: false,
  });
  const depthTexture = new DepthTexture(width, height, UnsignedIntType);
  depthTexture.minFilter = depthTexture.magFilter = LinearFilter;
  depthTexture.compareFunction = LessEqualCompare;
  depthTexture.generateMipmaps = false;
  target.depthTexture = depthTexture;
  return target;
}
function createSunShadowPass(viewer: any) {
  const { renderer, scene, shell, decor, avatar } = viewer;
  const coarsePointer = matchMedia("(pointer:coarse)").matches;
  const standardShadowWidth = Math.min(coarsePointer ? 1536 : 3072, renderer.capabilities.maxTextureSize);
  const resolution = () => (viewer.lowSpec ? Math.min(1024, standardShadowWidth) : standardShadowWidth);
  const daylightTarget = createShadowTarget(
    resolution(),
    Math.round((resolution() * sunShadowHeight) / sunShadowWidth),
  );
  const visitorTarget = createShadowTarget(coarsePointer ? 256 : 512, coarsePointer ? 256 : 512);
  const shadowScene = new Scene();
  const sunCamera = new OrthographicCamera(
    -sunShadowWidth / 2,
    sunShadowWidth / 2,
    sunShadowHeight / 2,
    -sunShadowHeight / 2,
    0.1,
    sunShadowFar + 0.1,
  );
  const visitorCamera = new OrthographicCamera(
    -walkerBodyWidth / 2,
    walkerBodyWidth / 2,
    walkerBodyWidth / 2,
    -walkerBodyWidth / 2,
    0.1,
    sunShadowFar + 0.1,
  );
  const depthMaterial = new MeshDepthMaterial({ side: DoubleSide, colorWrite: false });
  const alphaDepthMaterials = new Map<Texture, MeshDepthMaterial>();
  const shadowMeshes = new WeakMap<Object3D, Mesh>();
  const sunDirection = sunShadowUniforms.sunDirection.value;
  const sunMatrix = sunShadowUniforms.sunBasis.value;
  const visitorAnchor = new Vector3();
  let lastWarm: boolean | null = null;
  let lastVisitorX = NaN;
  let lastVisitorZ = NaN;
  let lastVisitorYaw = NaN;
  let visitorShadowReady = false;
  sunShadowUniforms.sunOcclusion.value = daylightTarget.depthTexture;
  sunShadowUniforms.walkerOcclusion.value = daylightTarget.depthTexture;
  sunShadowUniforms.sunFilter.value.set(
    sunShadowWidth / daylightTarget.width,
    walkerBodyWidth / visitorTarget.width,
  );
  shadowScene.matrixWorldAutoUpdate = false;
  visitorCamera.layers.set(9);
  avatar.root.traverse((node: any) => {
    if (node.isMesh && node.castShadow) {
      node.layers.enable(9);
    }
  });
  function addShadowCaster(node: any) {
    if (
      !node.isMesh ||
      node.isReflector ||
      node.userData.effect ||
      node.parent?.userData?.mergedBatch ||
      node.material.transparent ||
      node.material.defines?.WINDOW_PANE
    )
      return;
    let node2 = shadowMeshes.get(node);
    if (!node2) {
      let depthMaterial2 = depthMaterial;
      if (node.material.map && node.material.alphaTest > 0) {
        const { map, alphaTest } = node.material;
        if (!alphaDepthMaterials.has(map)) {
          alphaDepthMaterials.set(
            map,
            new MeshDepthMaterial({ map, alphaTest, side: DoubleSide, colorWrite: false }),
          );
        }
        depthMaterial2 = alphaDepthMaterials.get(map)!;
      }
      node2 = new Mesh(node.geometry, depthMaterial2);
      node2.matrixAutoUpdate = node2.matrixWorldAutoUpdate = false;
      shadowMeshes.set(node, node2);
    }
    node2.matrixWorld.copy(node.matrixWorld);
    shadowScene.add(node2);
  }
  function sync(layoutChanged: boolean) {
    const shadowWidth = resolution();
    if (shadowWidth !== daylightTarget.width) {
      daylightTarget.setSize(shadowWidth, Math.round((shadowWidth * sunShadowHeight) / sunShadowWidth));
      sunShadowUniforms.sunFilter.value.x = sunShadowWidth / shadowWidth;
      lastWarm = null;
    }
    const drawVisitorShadow = avatar.root.visible && !viewer.lowSpec;
    sunShadowUniforms.sunSamples.value = viewer.lowSpec ? 2 : viewer.moving && !viewer.capturing ? 4 : 8;
    sunShadowUniforms.walkerOcclusion.value = drawVisitorShadow
      ? visitorTarget.depthTexture
      : daylightTarget.depthTexture;
    sunShadowUniforms.walkerOn.value = drawVisitorShadow ? 1 : 0;
    const visitorDirty =
      drawVisitorShadow &&
      (!visitorShadowReady ||
        layoutChanged ||
        lastWarm !== viewer.warm ||
        viewer.agentActive ||
        lastVisitorX !== avatar.root.position.x ||
        lastVisitorZ !== avatar.root.position.z ||
        lastVisitorYaw !== avatar.root.rotation.y);
    if (lastWarm === viewer.warm && !layoutChanged && !visitorDirty) return;
    const previousTarget = renderer.getRenderTarget();
    const shadowsNeedUpdate = renderer.shadowMap.needsUpdate;
    const previousOverrideMaterial = scene.overrideMaterial;
    renderer.shadowMap.needsUpdate = false;
    try {
      if (layoutChanged || lastWarm !== viewer.warm) {
        sunDirection.copy(sunDirectionFor(viewer.warm));
        sunCamera.position.copy(sunTarget).addScaledVector(sunDirection, 13.1);
        sunCamera.lookAt(sunTarget);
        sunCamera.updateMatrixWorld();
        sunMatrix.multiplyMatrices(sunCamera.projectionMatrix, sunCamera.matrixWorldInverse);
        for (let node of [shell.base, decor]) {
          node.updateWorldMatrix(true, true);
          node.traverse(addShadowCaster);
        }
        if (layoutChanged) {
          bakeLampField(shell.base, decor);
        }
        renderer.setRenderTarget(daylightTarget);
        renderer.clear();
        renderer.render(shadowScene, sunCamera);
        lastWarm = viewer.warm;
      }
      if (visitorDirty) {
        visitorAnchor.copy(avatar.root.position);
        visitorAnchor.y += 0.878;
        sunShadowUniforms.walkerAnchor.value
          .copy(visitorAnchor)
          .applyMatrix4(sunMatrix)
          .multiplyScalar(0.5)
          .addScalar(0.5);
        visitorCamera.position.copy(visitorAnchor).addScaledVector(sunDirection, 13.1);
        visitorCamera.quaternion.copy(sunCamera.quaternion);
        visitorCamera.updateMatrixWorld();
        scene.overrideMaterial = depthMaterial;
        renderer.setRenderTarget(visitorTarget);
        renderer.clear();
        renderer.render(scene, visitorCamera);
        lastVisitorX = avatar.root.position.x;
        lastVisitorZ = avatar.root.position.z;
        lastVisitorYaw = avatar.root.rotation.y;
        visitorShadowReady = true;
      }
    } finally {
      shadowScene.clear();
      scene.overrideMaterial = previousOverrideMaterial;
      renderer.setRenderTarget(previousTarget);
      renderer.shadowMap.needsUpdate = shadowsNeedUpdate;
    }
  }
  return { sync };
}
const sunVisibilityGlsl = `
 uniform highp sampler2DShadow sunOcclusion;
 uniform highp sampler2DShadow walkerOcclusion;
 uniform vec3 sunDirection,walkerAnchor;
 uniform mat4 sunBasis;
 uniform vec2 sunFilter;
 uniform float walkerOn,sampleShift;
 uniform int sunSamples;
 const vec2 sunGate=vec2(${sunShadowWidth},${sunShadowHeight});
 const float sunDepthRange=${sunShadowFar.toFixed(1)};
 const float bodyGate=${walkerBodyWidth};
 // Plane correction lets neighbouring comparisons follow a sloped surface,
 // avoiding striped self-shadowing on grazing floors, tabletops and walls.
 float windowSun(vec3 loc,vec3 normal,float cosine,float radius){
    vec3 uvz=(sunBasis*vec4(loc,1.)).xyz*.5+.5;
    vec2 plane=(sunBasis*vec4(normal,0.)).xy*.5*sunGate;
    vec2 dz=plane/(max(.095,cosine)*sunDepthRange);
    float slope=1./max(.17,cosine);
    float bias=sunFilter.x*(.49+.86*slope)/sunDepthRange;
    vec3 p=vec3(uvz.xy,uvz.z-bias);
    float a=fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)));
    a=fract(a*52.982+sampleShift)*6.2831853;
    vec2 dir=vec2(cos(a),sin(a));
    float visible=0.;
    for(int sampleIndex=0;sampleIndex<16;sampleIndex++){
       if(sampleIndex>=sunSamples)break;
       vec2 off=dir*(sqrt((float(sampleIndex)+.5)/float(sunSamples))*radius);
       visible+=texture(sunOcclusion,p+vec3(off/sunGate,dot(off,dz)));
       dir=mat2(-.737369,-.67549,.67549,-.737369)*dir;
    }
    visible/=float(sunSamples);
    if(walkerOn>.5 && visible>.01){
       vec3 q=uvz-walkerAnchor;
       q.xy*=sunGate/bodyGate;
       if(max(abs(q.x),abs(q.y))<.492 && q.z>-.047){
         q+=.5;q.z-=sunFilter.y*(.63+.92*slope)/sunDepthRange;
         float through=0.;
         float r=.006+.019*smoothstep(-.017,.057,q.z-.5);
         for(int i=0;i<8;i++){
           vec2 off=dir*r*sqrt((float(i)+.5)*.125);
           through+=texture(walkerOcclusion,q+vec3(off/bodyGate,dot(off,dz)));
           dir=mat2(-.737369,-.67549,.67549,-.737369)*dir;
         }
         visible*=.125*through;
       }
    }
    return visible;
 }
`;
const sunLightGlsl = `
    vec3 sunRay=sunDirection;
    float incidence=dot(geometric,sunRay);
    // Cull rays that would have to enter above the roof or below a sill.
    float travel=min((loc.x+.102)/-sunRay.x,(11.373-loc.z)/sunRay.z);
    float atGlass=loc.y+max(travel,0.)*sunRay.y;
    float beam=0.;
    if(incidence>.045&&atGlass>.69&&atGlass<2.745&&travel>-.03&&loc.y<2.719){
      float radius=clamp(.007+travel*mix(.014,.011,late),.008,.069);
      beam=windowSun(loc,geometric,incidence,radius);
      beam*=smoothstep(.045,.16,incidence);
    }
    vec3 sunlight=mix(vec3(1.85,1.512,1.136),vec3(3.67,1.955,.732),late);
    vec3 litSun=beam*sunlight;
    float toward=clamp(dot(wn,sunRay),.0,1.);
    vec3 direct=litSun*toward;
    // Wrapped microfibres return a little of the light toward the lens.
    if(fiber>.5)direct*=.94+.22*pow(1.-view,2.);
    roomFlux+=direct;
    // The geometry supplies the occlusion. Use the perturbed shading normal
    // for the highlight, with a finite sun disc to bound very smooth metals.
    vec3 halfSun=normalize(sunRay+toEye);
    float highlight=max(.0,dot(halfSun,wn));
    float lobe=max(.026,pow(material.roughness,4.));
    float specShape=lobe/pow(max(.025,1.+(lobe-1.)*highlight*highlight),2.);
    vec3 glintF=mix(material.specularColor,vec3(1.),pow(1.-clamp(dot(halfSun,toEye),0.,1.),5.));
    reflectedLight.directSpecular=direct*glintF*min(3.8,specShape*.26/max(.23,view));
`;

export { sunShadowUniforms, attachSunShadowUniforms, sunDirectionFor, createSunShadowPass, sunVisibilityGlsl, sunLightGlsl };
