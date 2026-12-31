import {
  Color,
  Data3DTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Vector3,
  Vector4,
} from "three";
import { furnitureCatalog } from "../../../../design/catalog.ts";
import { lampFieldUniform, lampContributionGlsl } from "./lamp-field.ts";
import { attachSunShadowUniforms, sunVisibilityGlsl, sunLightGlsl } from "./solar-shadows.ts";
import { mediaSource, decodeMedia } from "../materials/textures.ts";

const fieldSizeX = 176;
const fieldSizeY = 48;
const fieldSizeZ = 192;
function createVoxelTexture(
  voxels: Uint8Array,
  width: number,
  height: number,
  depth: number,
  generateMipmaps = false,
): Data3DTexture {
  const texture = new Data3DTexture(voxels, width, height, depth);
  texture.minFilter = generateMipmaps ? LinearMipmapLinearFilter : LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = generateMipmaps;
  texture.needsUpdate = true;
  return texture;
}
const blankTexture = (): Data3DTexture => createVoxelTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, 1);
const lightUniforms = {
  lampField: lampFieldUniform,
  returnLight: { value: blankTexture() },
  traveler: { value: new Vector3(0, 0, 0) },
  footA: { value: new Vector4() },
  footB: { value: new Vector4() },
  dayPlus: { value: blankTexture() },
  dayMinus: { value: blankTexture() },
  furniture: { value: blankTexture() },
  roomPass: { value: 0 },
  simpleLighting: { value: 0 },
  movingPass: { value: 0 },
  openView: { value: 0 },
  late: { value: 0 },
};
let lightFieldsReady = false;
const returnLightFields: Data3DTexture[] = [];
async function gunzipBytes(filename: string): Promise<Uint8Array> {
  const stream = new Blob([decodeMedia(filename) as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function loadLightFields(): Promise<void> {
  if (!mediaSource("Daylight.gz") || !window.DecompressionStream) return;
  const [items, items2] = await Promise.all([gunzipBytes("Daylight.gz"), gunzipBytes("Sunlight.gz")]);
  const offset = 770 * 60 * 4;
  if (items2.length !== offset * 2) throw Error("Incompatible reflection field");
  for (let index = 0; index < 2; index++)
    returnLightFields[index] = createVoxelTexture(
      items2.subarray(index * offset, (index + 1) * offset),
      55,
      14,
      60,
    );
  const offset2 = 3080 * 120 * 4;
  if (items.length !== offset2 * 2) throw Error("Incompatible building lighting");
  lightUniforms.dayPlus.value = createVoxelTexture(items.subarray(0, offset2), 110, 28, 120);
  lightUniforms.dayMinus.value = createVoxelTexture(items.subarray(offset2), 110, 28, 120);
  lightUniforms.furniture.value = createVoxelTexture(
    new Uint8Array(fieldSizeX * fieldSizeY * fieldSizeZ * 4),
    fieldSizeX,
    fieldSizeY,
    fieldSizeZ,
    true,
  );
  lightFieldsReady = true;
}
function updateLightUniforms(
  interior: boolean,
  warm: boolean,
  openView = 0,
  avatar: any = null,
  simpleLighting = false,
  moving = false,
): boolean {
  lightUniforms.openView.value = openView;
  lightUniforms.simpleLighting.value = simpleLighting ? 1 : 0;
  lightUniforms.movingPass.value = moving && !simpleLighting ? 1 : 0;
  if (lightFieldsReady) {
    lightUniforms.returnLight.value = returnLightFields[warm ? 1 : 0];
  }
  const root = avatar?.root;
  if (openView && root?.visible) {
    const { x, z } = root.position;
    const y = root.rotation.y;
    const cosAngle = Math.cos(y);
    const sinAngle = Math.sin(y);
    lightUniforms.traveler.value.set(x, z, 1);
    for (let index = 0; index < 2; index++) {
      const shoe = avatar.shoes[index];
      const x2 = shoe.position.x;
      const z2 = shoe.position.z;
      (index ? lightUniforms.footB.value : lightUniforms.footA.value).set(
        x + cosAngle * x2 + sinAngle * z2,
        z + cosAngle * z2 - sinAngle * x2,
        y + shoe.rotation.y,
        shoe.material.opacity,
      );
    }
  } else lightUniforms.traveler.value.z = 0;
  lightUniforms.roomPass.value = interior && lightFieldsReady ? 1 : 0;
  lightUniforms.late.value = warm ? 1 : 0;
  return !!lightUniforms.roomPass.value;
}
function sampleOccluders(node: any): Float32Array {
  const entries: number[] = [];
  const value = new Matrix4().copy(node.matrixWorld).invert();
  const matrix = new Matrix4();
  const entries2 = [new Vector3(), new Vector3(), new Vector3()];
  const vector = new Vector3();
  const vector2 = new Vector3();
  const lookup = new Map<number, number>();
  node.traverse((node2: any) => {
    if (!node2.isMesh || node2.userData.effect || node2.material.transparent) return;
    const geometry = node2.geometry;
    const position = geometry.attributes.position;
    const vertexColor = geometry.attributes.color;
    const index = geometry.index;
    const color = node2.material.color || new Color(0.72, 0.72, 0.72);
    const baseColor = [Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b)];
    matrix.multiplyMatrices(value, node2.matrixWorld);
    const count = (index || position).count;
    for (let index2 = 0; index2 < count; index2 += 3) {
      const v0 = index ? index.getX(index2) : index2;
      for (let index3 = 0; index3 < 3; index3++)
        entries2[index3]
          .fromBufferAttribute(position, index ? index.getX(index2 + index3) : index2 + index3)
          .applyMatrix4(matrix);
      const value2 = vertexColor
        ? [
            Math.min(1, baseColor[0] * vertexColor.getX(v0)),
            Math.min(1, baseColor[1] * vertexColor.getY(v0)),
            Math.min(1, baseColor[2] * vertexColor.getZ(v0)),
          ]
        : baseColor;
      const [entries22, entries23, entries24] = entries2;
      vector.subVectors(entries23, entries22);
      vector2.subVectors(entries24, entries22);
      const value3 = Math.max(
        1,
        Math.ceil(Math.max(vector.length(), vector2.length(), entries23.distanceTo(entries24)) / 0.044),
      );
      const offset = vector.cross(vector2).length() * 0.5;
      if (offset < 3e-7) continue;
      const value4 = Math.min(1.5, (offset * 2) / (value3 * (value3 + 1) * 0.00142));
      for (let index3 = 0; index3 < value3; index3++)
        for (let index4 = 0; index4 < value3 - index3; index4++) {
          const offset2 = (index3 + 0.3333) / (value3 + 1e-4);
          const offset3 = (index4 + 0.3333) / (value3 + 1e-4);
          const offset4 = 1 - offset2 - offset3;
          const offset5 = entries22.x * offset4 + entries23.x * offset2 + entries24.x * offset3;
          const offset6 = entries22.y * offset4 + entries23.y * offset2 + entries24.y * offset3;
          const offset7 = entries22.z * offset4 + entries23.z * offset2 + entries24.z * offset3;
          const offset8 =
            (Math.round(offset5 * 31) + 96) * 4e4 +
            (Math.round(offset6 * 31) + 72) * 200 +
            Math.round(offset7 * 31) +
            96;
          const entryIndex = lookup.get(offset8);
          if (entryIndex !== void 0) {
            entries[entryIndex] = Math.min(2.8, entries[entryIndex] + value4);
            continue;
          }
          lookup.set(offset8, entries.length + 3);
          entries.push(offset5, offset6, offset7, value4, ...value2);
        }
    }
  });
  return new Float32Array(entries);
}
function bakeFurnitureField(input: Map<any, any>): void {
  if (!lightFieldsReady) return;
  const value = lightUniforms.furniture.value;
  const data = value.image.data as Uint8Array;
  data.fill(0);
  for (let value2 of input.values()) {
    const { item, g: green } = value2;
    if (furnitureCatalog[item.kind].flat) continue;
    const items = (value2.cloud ??= sampleOccluders(green));
    const offset = Math.cos(item.a) * item.scale;
    const offset2 = Math.sin(item.a) * item.scale;
    for (let itemIndex = 0; itemIndex < items.length; itemIndex += 7) {
      const offset3 =
        (item.x + items[itemIndex] * offset + items[itemIndex + 2] * offset2 + 0.236) * 16 - 0.5;
      const offset4 = ((item.y || 0) + items[itemIndex + 1] * item.scale + 0.05) * 16 - 0.5;
      const offset5 =
        (item.z - items[itemIndex] * offset2 + items[itemIndex + 2] * offset + 0.246) * 16 - 0.5;
      if (
        offset3 < 0 ||
        offset3 >= fieldSizeX - 1 ||
        offset4 < 0 ||
        offset4 >= fieldSizeY - 1 ||
        offset5 < 0 ||
        offset5 >= fieldSizeZ - 1
      )
        continue;
      const offset6 = offset3 | 0;
      const offset7 = offset4 | 0;
      const offset8 = offset5 | 0;
      const offset9 = (offset6 + fieldSizeX * (offset7 + fieldSizeY * offset8)) * 4;
      const offset10 = items[itemIndex + 3] * 113 * item.scale * item.scale;
      for (let index = 0; index < 8; index++) {
        const offset11 = index & 1;
        const offset12 = (index >> 1) & 1;
        const offset13 = index >> 2;
        const index2 = offset9 + 4 * (offset11 + fieldSizeX * (offset12 + fieldSizeY * offset13));
        const value3 = Math.min(
          255 - data[index2 + 3],
          Math.round(
            offset10 *
              (offset11 ? offset3 - offset6 : offset6 + 1 - offset3) *
              (offset12 ? offset4 - offset7 : offset7 + 1 - offset4) *
              (offset13 ? offset5 - offset8 : offset8 + 1 - offset5),
          ),
        );
        if (value3 > 0) {
          data[index2] += value3 * items[itemIndex + 4];
          data[index2 + 1] += value3 * items[itemIndex + 5];
          data[index2 + 2] += value3 * items[itemIndex + 6];
          data[index2 + 3] += value3;
        }
      }
    }
  }
  value.needsUpdate = true;
}
function applyLightUniforms(shader: any): void {
  Object.assign(shader.uniforms, lightUniforms);
  attachSunShadowUniforms(shader);
}
const interiorLightChunk =
  sunVisibilityGlsl +
  `
 uniform highp sampler3D lampField,returnLight;
 uniform float bulb;
 uniform highp sampler3D dayPlus;
 uniform highp sampler3D dayMinus;
 uniform highp sampler3D furniture;
 uniform float roomPass;
 uniform float simpleLighting;
 uniform float movingPass;
 uniform float openView;
 uniform float late;
 uniform vec3 traveler;
 uniform vec4 footA;
 uniform vec4 footB;
 float groundFoot(vec2 location,vec4 shoe){
    vec2 dir=vec2(sin(shoe.z),cos(shoe.z));
    vec2 offset=location-shoe.xy;
    vec2 p=vec2(dot(offset,vec2(dir.y,-dir.x)),dot(offset,dir));
    vec2 nearSole=p/vec2(.084,.152);
    vec2 spread=p/vec2(.154,.222);
    return shoe.w*(.932*exp(-1.64*dot(nearSole,nearSole))+.34*exp(-dot(spread,spread)));
 }
 // Six cosine responses fit the narrow transitions near a reveal
 // without producing a negative lobe along the opposite wall.
 vec3 skyLight(vec3 point,vec3 n,out vec3 direction){
    vec3 uv=(point+vec3(.236,.002,.246)+.068*n)/vec3(11.,2.8,12.);
    vec4 a=texture(dayPlus,uv),b=texture(dayMinus,uv);
    vec3 pos=a.rgb*a.rgb*8.,neg=b.rgb*b.rgb*8.;
    vec3 response=mix(neg,pos,step(vec3(0.),n));
    float E=dot(n*n,response);
    vec3 d=pos-neg;
    // Slightly broaden the cosine lobes away from the axes.
    E+=.275*dot(n-n*abs(n),d);
    E=max(.02,E);
    direction=normalize(d+vec3(-.012,.028,.022));
    vec3 tint=vec3(a.a*.80+.60,1.,b.a*.80+.60);
    float blue=max(0.,dot(n,direction))*smoothstep(.35,1.86,E);
    vec3 bounce=mix(vec3(1.),tint,.54)*mix(vec3(1.),vec3(.946,.988,1.06),blue);
    vec3 tintSky=mix(vec3(.906,.919,.929),vec3(.525,.493,.466),late);
    return (.102+.918*pow(E,.762))*bounce*tintSky;
 }
 vec4 blockingAt(vec3 point,float lod){
  return textureLod(furniture,(point+vec3(.236,.05,.246))/vec3(11.,3.,12.),lod);
 }
 vec3 occluded(vec3 loc,vec3 n,vec3 lightDir,out float contact){
    float lit=clamp(.33+.67*dot(n,lightDir),0.,1.);
    vec3 D=normalize(lightDir+n*max(.0,.37-dot(n,lightDir)));
    vec4 nearHit=blockingAt(loc+n*.115,1.12);
    vec4 midHit=blockingAt(loc+n*.255,2.24);
    vec4 acc;
    if(movingPass>.5){
      vec4 shade=blockingAt(loc+n*.11+D*.42,2.6);
      acc=.55*nearHit+1.65*midHit+shade*(.75+lit*1.75);
    }else{
      vec4 farHit=blockingAt(loc+n*.56,3.39);
      vec4 shade=blockingAt(loc+n*.061+D*.158,1.56);
      shade+=blockingAt(loc+n*.097+D*.388,2.63)*1.33;
      shade+=blockingAt(loc+n*.164+D*.830,3.64)*1.38;
      acc=.47*nearHit+.80*midHit+1.38*farHit+shade*(.25+lit*.618);
    }
    vec3 lightColor=clamp(acc.rgb/(.001+acc.a),vec3(0.),vec3(1.));
    float dens=acc.a;
    contact=exp(-1.068*dens);
    return mix(vec3(.15)+.273*lightColor,vec3(1.),contact);
 }
`;
const surfaceLightingChunk = `
 if(roomPass>.5){
    vec3 roomDirection;
    vec3 geometric=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz);
    vec3 daylight=skyLight(loc,wn,roomDirection);
    if(compose.y>.5&&simpleLighting<.5&&movingPass<.5){
       vec3 t=normalize(cross(geometric,abs(geometric.y)<.72?vec3(0.,1.,0.):vec3(1.,0.,0.)));
       vec3 b=cross(geometric,t);
       vec3 unused;
       vec3 diag=(t+b)*.067;
       vec3 diag2=(t-b)*.067;
       daylight=daylight*.36+.16*(skyLight(loc+diag,wn,unused)+skyLight(loc-diag,wn,unused)+skyLight(loc+diag2,wn,unused)+skyLight(loc-diag2,wn,unused));
    }
    float shadowing=1.;
    vec3 visibility=vec3(1.);
    if(simpleLighting<.5){
      visibility=occluded(loc,geometric,roomDirection,shadowing);
    }
    float edgeStrength=1.-.014*edge*face-.024*abs(wn.y)*softwall;
    edgeStrength*=1.-.021*face*exp(-dt*24.)-.021*abs(wn.y)*exp(-field.r*22.)*edge;
    // Secondary solar light starts at the first diffuse hit. Direction
    // and energy are traced for the full shell at each time of day.
    vec3 hit=(loc+vec3(.236,.002,.246)+geometric*.089)/vec3(11.,2.8,12.);
    vec4 fieldSun=texture(returnLight,hit);
    float reflected=.48*fieldSun.w*fieldSun.w*max(.0,1.+dot(wn,2.*fieldSun.xyz-1.));
    vec3 bounceTint=mix(vec3(1.514,1.266,1.049),vec3(2.94,1.454,.469),late);
    vec3 roomFlux=(daylight+reflected*bounceTint)*visibility*edgeStrength;
    float align=max(.0,dot(wn,roomDirection));
    float fiber=compose.x,plaster=compose.y;
    vec3 toEye=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):normalize(cameraPosition-loc);
    float view=clamp(dot(wn,toEye),.0,1.);
    if(plaster>0.){
      float plasterGain=plaster>1.5?.837:mix(1.036,.761,smoothstep(.54,1.263,dot(daylight,vec3(.273,.625,.102))));
      if(plaster<1.5){
        // Desaturate bounce from large warm surfaces close to the sill.
        roomFlux=mix(roomFlux,vec3(dot(roomFlux,vec3(.21,.72,.07))),.166);
        plasterGain+=.086*smoothstep(5.31,6.85,loc.x)*smoothstep(6.85,7.55,loc.z);
      }
      roomFlux*=plasterGain*vec3(1.,1.008,1.012);
      roomFlux+=vec3(.032)*(1.-smoothstep(.19,.68,roomFlux.g))*(.782+.218*shadowing);
      if(simpleLighting<.5){
        vec3 pos=loc*423.;
        vec3 p=fract(floor(pos)*vec3(.1211,.1727,.0961));
        p+=dot(p,p.yzx+33.33);
        float fleck=fract((p.x+p.y)*p.z);
        roomFlux*=1.+(fleck-.5)*.021*(1.-smoothstep(.001,.007,length(fwidth(loc))));
      }
    }
    if(compose.z>.5){
      float back=max(.0,-dot(roomDirection,wn));
      roomFlux+=visibility*vec3(.29,.366,.162)*back;
    }
    if(compose.z<-.5){
      // Broad cheek and hair response to the same windows that light the rooms.
      vec3 rimLight=mix(vec3(1.,1.014,1.039),vec3(1.09,.817,.617),late);
      float fringe=pow(1.-view,2.);
      if(compose.z> -1.5){
         float wrapped=max(0.,(.39+dot(wn,roomDirection))/1.39);
         float back=pow(max(0.,-dot(roomDirection,toEye)),2.);
         roomFlux=roomFlux*vec3(.921,.948,.96)+vec3(.112,.057,.039)*visibility*(wrapped+.79*back*fringe);
         roomFlux+=rimLight*(.078*fringe+.042*wrapped);
         if(openView<.5){
           // Soft light returned from the glass and the overhead vanity light.
           float vanity=smoothstep(5.52,6.45,loc.x);
           float fill=max(0.,.39+.61*dot(wn,normalize(toEye+vec3(-.21,.62,0.))));
           roomFlux+=rimLight*vec3(.93,1.,1.06)*(.17+.25*vanity)*fill;
         }
         reflectedLight.indirectSpecular*=.682;
      }else if(compose.z> -2.5){
         float streak=pow(max(0.,dot(wn,normalize(toEye+roomDirection))),8.);
         roomFlux*=1.013+.21*align;
         reflectedLight.indirectSpecular+=rimLight*visibility*(.0135*streak+.021*fringe)*(.43+.57*align);
      }else{
         roomFlux+=visibility*rimLight*.158;
         vec3 windowLight=normalize(roomDirection+vec3(.37,.671,-.22));
         float glint=pow(max(0.,dot(wn,normalize(toEye+windowLight))),184.);
         vec3 reflected=normalize(reflect(-normalize(vViewPosition),normal));
         vec2 catchLight=(reflected.xy-vec2(-.35,.48))*vec2(1.,.62);
         float pane=(1.-smoothstep(.041,.116,length(catchLight)))*smoothstep(.57,.72,reflected.z);
         #ifdef USE_MAP
          // Small second highlight in the cornea, following ocular rotation.
          vec2 focusUV=vMapUv-(vMapUv.x<.5?vec2(.298,.297):vec2(.697,.698));
          float pupil=1.-smoothstep(.021,.051,length(focusUV-vec2(-.032,.036)));
          pane+=.512*pupil;
         #endif
         if(openView<.5){
           // A broad environment highlight should never wash out the pupil.
           reflectedLight.indirectSpecular*=.10;
           reflectedLight.directSpecular*=.18;
           glint*=.42;
           pane*=.59;
         }
         reflectedLight.indirectSpecular+=rimLight*(glint*.47+.661*pane);
      }
    }
    if(fiber>.5){
      // A broad sheen near the grazing angle follows the woven micro-normal.
      float thread=.054+.123*pow(1.-view,2.);
      float forward=pow(1.-.5*(dot(roomDirection,toEye)+1.),3.);
      float fuzz=.036+thread*(.187+align)+.18*forward*align;
      roomFlux*=1.+.225*(align-.42);
      float threadLight=clamp(dot(wn-geometric,roomDirection),-.34,.34);
      roomFlux*=1.+threadLight*mix(.34,.08,step(.5,openView));
      roomFlux+=vec3(.98,1.,1.04)*fuzz*visibility;
    }
    // In an elevated view the ceiling is cut away but the room still
    // receives the same sky, bounce, fabric response and furnishing shadows.
    // Give deep rooms a small amount of broad fill from the open side.
    if(openView>.5){
      float up=clamp(wn.y+.2,0.,1.);
      float rim=smoothstep(2.36,2.735,loc.y);
      float cut=openView>1.5?1.:.42;
      vec3 tint=mix(vec3(1.012,1.,.971),vec3(1.22,.827,.615),late);
      roomFlux+=cut*(.013+.054*up+.103*rim)*visibility*tint;
      roomFlux*=1.+.048*cut;
      roomFlux*=.977+.065*(align-.5);
      // A thin, neutral face on the return where the follow lens cuts a wall.
      if(geometric.y>.96&&plaster>.5&&abs(loc.y-.231)<.003)roomFlux=.802*tint;
      if(plaster>2.5){
        roomFlux=(.595+.134*geometric.y-.096*geometric.x+.071*loc.y)*tint;
        roomFlux*=.783+.217*smoothstep(.0,.124,abs(.895-loc.y));
      }
      if(fiber>.5){
         float pile=clamp(dot(wn-geometric,roomDirection),-.32,.32);
         float edgeLight=pow(1.-view,2.29);
         roomFlux*=1.+.41*pile;
         reflectedLight.indirectSpecular+=tint*(.0038+.055*edgeLight)*visibility*(.45+.75*align);
      }
      vec2 check=(loc.xz+.093*geometric.xz+vec2(.25,.15))/vec2(10.8,11.6);
      float outside=1.-smoothstep(.12,.83,texture2D(roomField,check).a);
      if(outside>.01){
        vec3 softbox=normalize(vec3(-.773,.69,.335));
        float normalLight=.55+.284*dot(geometric,softbox);
        float sideFill=.104*smoothstep(.0,2.73,loc.y);
        float ambient=.793+.207*smoothstep(-.18,.62,loc.y);
        vec3 exterior=vec3(.994,1.,1.019)*(normalLight+sideFill)*ambient;
        exterior*=mix(vec3(1.),vec3(1.09,.904,.777),late*.76);
        roomFlux=mix(roomFlux,exterior,outside);
        reflectedLight.directDiffuse*=1.-outside;
        reflectedLight.directSpecular*=1.-outside;
      }
      if(traveler.z>.5&&loc.y<.06&&wn.y>.70){
         vec2 shift=loc.xz-traveler.xy;
         if(dot(shift,shift)<2.25){
           // Ground the moving soles on oak, tile and rugs. A broad penumbra
           // moves away from the brightest window and follows the stance.
           vec2 center=shift+.237*roomDirection.xz;
           float haze=.221*exp(-5.34*dot(center,center))+.116*exp(-13.3*dot(shift,shift));
           float occlusion=groundFoot(loc.xz,footA)+groundFoot(loc.xz,footB);
           float transmission=max(.23,1.-haze-occlusion);
           roomFlux*=mix(vec3(1.),vec3(transmission),smoothstep(.7,.955,wn.y));
           reflectedLight.indirectSpecular*=.5+.5*transmission;
         }
      }
    }
    ${lampContributionGlsl}
    ${sunLightGlsl}
    reflectedLight.indirectDiffuse=material.diffuseColor*roomFlux*compose.w;
    reflectedLight.directDiffuse=vec3(0.);
    reflectedLight.indirectSpecular*=.92*mix(.52,1.,shadowing);
    /* HIGHLIGHTS */
 }
`;

export {
  lightUniforms,
  loadLightFields,
  updateLightUniforms,
  bakeFurnitureField,
  applyLightUniforms,
  interiorLightChunk,
  surfaceLightingChunk,
};
