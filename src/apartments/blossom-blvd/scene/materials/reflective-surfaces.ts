import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from "three";
import { reflectionUniforms } from "../renderer/reflections.ts";

function assignReflectionUniforms(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, reflectionUniforms);
}
function materialFinishProfile(material: MeshStandardMaterial): string {
  return material.name === "Plank oak"
    ? "oak"
    : material.name === "Quartz worktop"
      ? "stone"
      : material.name === "Microwave glass"
        ? "glass"
        : material.name === "Undermount steel"
          ? "sink"
          : material.name === "Polished nickel"
            ? "chrome"
            : material.name === "Brushed appliance" || material.name === "Refrigerator satin"
              ? "steel"
              : material.metalness >= 0.48 || material.name.startsWith("Veined stone")
                ? "probe"
                : "matte";
}
const reflectionSamplerChunk = (surface: string): string => `
 uniform sampler2D ${surface}Mirror;
 uniform mat4 ${surface}Basis;
 vec3 reflectionAt(vec3 position,float blur,vec2 bump){
    vec4 t=${surface}Basis*vec4(position,1.);
    vec2 uv=t.xy/t.w+bump;
    return textureLod(${surface}Mirror,clamp(uv,vec2(.001),vec2(.999)),blur).rgb;
 }
`;
const finishUniformPrelude = (surface: string): string => {
  let shaderCode = `uniform float reflectionPass;uniform float wetRange;
`;
  return surface === "matte"
    ? shaderCode
    : surface === "oak"
      ? shaderCode + reflectionSamplerChunk("floor")
      : surface === "stone"
        ? shaderCode + reflectionSamplerChunk("stone")
        : ((surface === "steel" || surface === "glass") && (shaderCode += reflectionSamplerChunk("steel")),
          shaderCode +
            `
 uniform highp samplerCube loungeProbe;
 uniform highp samplerCube galleyProbe;
 // Project the reflected ray onto the bounds of its room before
 // sampling the local capture. This keeps window highlights in place.
 vec3 correctRay(vec3 p,vec3 r,vec3 lo,vec3 hi,vec3 eye){
   vec3 t=max((lo-p)/r,(hi-p)/r);
   return p+r*max(.03,min(t.x,min(t.y,t.z)))-eye;
 }
 vec3 atProbe(vec3 p,vec3 r,float blur){
   bool kitchen=p.z>8.05&&p.x<5.;
   if(kitchen){
     vec3 ray=correctRay(p,r,vec3(-.08,0.,7.13),vec3(4.57,2.73,11.42),vec3(3.77,1.334,9.907));
     return textureLod(galleyProbe,ray,blur).rgb;
   }
   if(p.z<7.98&&p.z>3.75&&p.x<4.9){
     vec3 ray=correctRay(p,r,vec3(-.08,0.,3.8),vec3(4.92,2.73,8.39),vec3(2.13,.924,5.72));
     return textureLod(loungeProbe,ray,blur).rgb;
   }
   if(p.x>5.12&&p.z>6.6)r=vec3(-r.z,r.y,r.x);
   return textureLod(loungeProbe,r,blur).rgb;
 }
 `);
};
const finishHighlightBlock = (surface: string): string =>
  surface === "matte"
    ? ""
    : `
 if(reflectionPass>.5){
   float ct=max(0.,dot(wn,toEye));
   ${
     surface === "oak"
       ? `
   float fresnel=.031+.446*pow(1.-ct,4.29);
   float blur=clamp(1.039+roughnessFactor*5.372-ct*.51,1.,4.5);
   vec3 ref=reflectionAt(loc,blur,wn.xz*.071);
   reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,ref*(fresnel+.014)*(1.208-.897*roughnessFactor),.94);
   reflectedLight.indirectDiffuse*=1.-min(.37,fresnel*.78);
 `
       : surface === "stone"
         ? `
   if(wetRange>.0&&abs(geometric.y)>.90){
     vec3 ref=reflectionAt(loc,1.22+.739*roughnessFactor,wn.xz*.09);
     float fresnel=.045+.58*pow(1.-ct,4.);
     reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,ref*fresnel*.912,wetRange);
     reflectedLight.indirectDiffuse*=1.-min(.37,fresnel*.74);
   }
 `
         : `
   vec3 eye=-toEye;
   vec3 ray=reflect(eye,wn);
   float rough=clamp(material.roughness,.03,1.);
   float blur=clamp(.68+8.28*rough,1.03,6.31);
   vec3 spec=atProbe(loc,ray,blur);
   ${
     surface === "sink"
       ? `
    vec3 local=loc-vec3(2.866,.891,9.878);
    float reach=(.917-loc.y)/max(.001,ray.y);
    vec2 cutout=abs(local.xz+ray.xz*reach)-vec2(.211,.305);
    float admit=(1.-smoothstep(-.08,.079,max(cutout.x,cutout.y)))*smoothstep(.01,.17,ray.y);
    float softness=smoothstep(.758,.9,loc.y);
    vec3 reflected=vec3(.395,.344,.309)*(.412+softness*.87);
    reflected*=.87+.135*sin(23.*local.z+local.x*4.)+.117*cos(24.*local.x);
    spec=mix(reflected,spec,.082+.916*admit);
   `
       : ""
   }
   float f=pow(1.-ct,5.);
   vec3 fres=mix(material.specularColor,vec3(1.),f);
   ${
     surface === "steel" || surface === "glass"
       ? `
   if(wetRange>0.&&geometric.x<-.96){
     vec3 view=reflectionAt(loc,${surface === "glass" ? "1.14" : "3.11"},wn.yz*.021);
     spec=mix(spec,view,wetRange);
   }
   `
       : ""
   }
   float metalGain=${surface === "glass" ? ".91" : surface === "steel" ? "1.031" : surface === "chrome" ? "1.12" : ".99"};
   vec3 indirect=spec*fres*metalGain*mix(.7,1.,shadowing);
   reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,indirect,${surface === "glass" ? ".99" : surface === "steel" ? ".935" : ".82"});
 `
   }
 }
 `;

export { assignReflectionUniforms, materialFinishProfile, finishUniformPrelude, finishHighlightBlock };
