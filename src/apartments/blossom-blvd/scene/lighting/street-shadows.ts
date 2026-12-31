import {
  DepthTexture,
  DoubleSide,
  type Material,
  Matrix4,
  type Mesh,
  MeshDepthMaterial,
  NearestFilter,
  type Object3D,
  OrthographicCamera,
  RedFormat,
  Scene,
  UnsignedIntType,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { sunDirectionFor } from "./solar-shadows.ts";
import { textures } from "../materials/textures.ts";

const streetUniforms: {
  streetDirection: { value: Vector3 | null };
  sunDepth: { value: DepthTexture | null };
  sunMatrix: { value: Matrix4 };
  sunTexel: { value: number };
} = {
  streetDirection: { value: null },
  sunDepth: { value: null },
  sunMatrix: { value: new Matrix4() },
  sunTexel: { value: 0 },
};
function createStreetShadowPass(scene: Object3D, renderer: WebGLRenderer): (warm: boolean) => void {
  const streetscape = scene.getObjectByName("Streetscape");
  if (!streetscape) return () => {};
  const value = matchMedia("(pointer:coarse)").matches
    ? 1536
    : Math.min(4096, renderer.capabilities.maxTextureSize);
  const renderTarget = new WebGLRenderTarget(value, value, {
    format: RedFormat,
    depthBuffer: true,
    generateMipmaps: false,
  });
  const depthTexture = new DepthTexture(value, value, UnsignedIntType);
  depthTexture.minFilter = depthTexture.magFilter = NearestFilter;
  depthTexture.generateMipmaps = false;
  renderTarget.depthTexture = depthTexture;
  const scene2 = new Scene();
  const camera = new OrthographicCamera(-48, 48, 46, -46, 0.2, 221);
  const vector = new Vector3(-6, -2, 12);
  const material = new MeshDepthMaterial({ side: DoubleSide });
  const material2 = new MeshDepthMaterial({ map: textures.crown, alphaTest: 0.46, side: DoubleSide });
  const entries: [Mesh, Material | Material[], MeshDepthMaterial][] = [];
  streetscape.traverse((node: any) => {
    if (node.isMesh) {
      entries.push([node, node.material, node.material.map === textures.crown ? material2 : material]);
    }
  });
  streetUniforms.sunDepth.value = depthTexture;
  streetUniforms.sunTexel.value = 1 / value;
  return (input: boolean) => {
    const value2 = sunDirectionFor(input);
    if (streetUniforms.streetDirection.value === value2) return;
    camera.position.copy(vector).addScaledVector(value2, 105);
    camera.lookAt(vector);
    camera.updateMatrixWorld();
    const value3 = renderer.getRenderTarget();
    const needsUpdate = renderer.shadowMap.needsUpdate;
    scene2.add(streetscape);
    try {
      for (let [entry, , entry2] of entries) entry.material = entry2;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(renderTarget);
      renderer.clear();
      renderer.render(scene2, camera);
      streetUniforms.streetDirection.value = value2;
      streetUniforms.sunMatrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    } finally {
      renderer.setRenderTarget(value3);
      renderer.shadowMap.needsUpdate = needsUpdate;
      for (let [entry, entry2] of entries) entry.material = entry2;
      scene.add(streetscape);
    }
  };
}
const streetLightChunk = `
 varying vec3 cityPos;
 uniform vec3 noon,streetDirection;uniform float outsideBoost;
 uniform highp sampler2D sunDepth;uniform mat4 sunMatrix;uniform float sunTexel;
 float sunlight(vec3 world){
   vec3 uv=(sunMatrix*vec4(world,1.)).xyz*.5+.5;
   float margin=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
   if(margin<0.||sunTexel<=0.)return 1.;
   vec2 offset=fract(uv.xy/sunTexel-.5);
   float d=0.;
   for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
     vec2 q=vec2(float(i),float(j))-offset;
     vec2 weight=min(vec2(1.),vec2(2.)-abs(q));
     float z=texture2D(sunDepth,uv.xy+q*sunTexel).x;
     d+=step(z+.000269+sunTexel*.36,uv.z)*weight.x*weight.y;
   }
   return 1.-(d/9.)*smoothstep(.0,.047,margin);
 }
`;

export { streetUniforms, createStreetShadowPass, streetLightChunk };
