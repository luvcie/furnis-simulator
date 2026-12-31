import { DataTexture, LinearFilter, type MeshStandardMaterial, type Object3D, RGBAFormat, ShaderChunk, Vector4 } from "three";
import { floorAreas } from "../rooms.ts";
import { obstacleRects, wallRects, windowSpans } from "../shell.ts";
import { clamp } from "../math.ts";
import {
  assignReflectionUniforms,
  materialFinishProfile,
  finishUniformPrelude,
  finishHighlightBlock,
} from "../materials/reflective-surfaces.ts";
import { applyLightUniforms, interiorLightChunk, surfaceLightingChunk } from "./indirect-light.ts";

function buildRoomField() {
  const fieldWidth = 216;
  const fieldHeight = 232;
  const bytes = new Uint8Array(fieldWidth * fieldHeight * 4);
  const items: Array<[number, number, number, number]> = [
    ...wallRects,
    [2.32, 8.4, 3.23, 11.15],
    [4.235, 8.18, 4.73, 10.41],
  ];
  const windowSpans2: Array<[number, number, number, number]> = windowSpans.flatMap(
    ([windowSpan, windowSpan2, windowSpan3]) => {
      const count = Math.round((windowSpan3 - windowSpan2) * 2);
      return Array.from({ length: count }, (_entry, index): [number, number, number, number] => {
        const offset3 = windowSpan2 + ((index + 0.5) * (windowSpan3 - windowSpan2)) / count;
        return windowSpan === "west"
          ? [-0.08, offset3, 0, (windowSpan3 - windowSpan2) / count]
          : [offset3, 11.35, 1, (windowSpan3 - windowSpan2) / count];
      });
    },
  );
  const callback = (input: number, input2: number, input3: number, input4: number) => {
    const offset3 = 1 / (input3 - input || 1e-5);
    const offset4 = 1 / (input4 - input2 || 1e-5);
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      const offset5 = (item[0] - input) * offset3;
      const offset6 = (item[2] - input) * offset3;
      const value = Math.max(0.01, Math.min(offset5, offset6));
      const value2 = Math.min(0.986, Math.max(offset5, offset6));
      if (value > value2) continue;
      const offset7 = (item[1] - input2) * offset4;
      const offset8 = (item[3] - input2) * offset4;
      if (Math.max(value, Math.min(offset7, offset8)) <= Math.min(value2, Math.max(offset7, offset8)))
        return false;
    }
    return true;
  };
  const callback2 = (input: number, input2: number, input3: number) => {
    let amount = 1.2;
    for (let index = 0; index < obstacleRects.length; index++) {
      const obstacleRect = obstacleRects[index];
      const value = Math.max(0, obstacleRect[0] - input, input - obstacleRect[2]);
      const value2 = Math.max(0, obstacleRect[1] - input2, input2 - obstacleRect[3]);
      amount = Math.min(amount, value * value + value2 * value2);
    }
    bytes[input3 + 0] = Math.round(255 * Math.min(1, Math.sqrt(amount)));
    bytes[input3 + 3] = floorAreas.some(
      ([floorArea, floorArea2, floorArea3, floorArea4]) =>
        input >= floorArea && input <= floorArea3 && input2 >= floorArea2 && input2 <= floorArea4,
    )
      ? 255
      : 0;
  };
  for (let index = 0; index < fieldHeight; index++)
    for (let index2 = 0; index2 < fieldWidth; index2++)
      callback2(
        (index2 + 0.5) * 0.05 - 0.25,
        (index + 0.5) * 0.05 - 0.15,
        4 * (index2 + index * fieldWidth),
      );
  const offset = fieldWidth / 2;
  const offset2 = fieldHeight / 2;
  const entries = [new Float32Array(offset * offset2), new Float32Array(offset * offset2)];
  for (let index = 0; index < offset2; index++)
    for (let index2 = 0; index2 < offset; index2++) {
      const offset3 = (index2 + 0.5) * 0.1 - 0.25;
      const offset4 = (index + 0.5) * 0.1 - 0.15;
      for (let [windowSpans22, windowSpans23, entryIndex, windowSpans24] of windowSpans2) {
        const offset5 = (windowSpans22 - offset3) ** 2 + (windowSpans23 - offset4) ** 2;
        if (offset5 < 60 && callback(offset3, offset4, windowSpans22, windowSpans23)) {
          entries[entryIndex][index2 + offset * index] += windowSpans24 / (1.8 + offset5 * 0.71);
        }
      }
    }
  for (let index = 0; index < 2; index++) {
    const entry = entries[index];
    for (let index2 = 0; index2 < 3; index2++) {
      const entry2 = entry.slice();
      for (let index3 = 0; index3 < offset2; index3++)
        for (let index4 = 0; index4 < offset; index4++) {
          let amount = 0;
          let index5 = 0;
          for (let index6 = -1; index6 <= 1; index6++)
            for (let index7 = -1; index7 <= 1; index7++) {
              amount +=
                entry2[
                  clamp(index4 + index6, 0, offset - 1) + offset * clamp(index3 + index7, 0, offset2 - 1)
                ];
              index5++;
            }
          entry[index4 + index3 * offset] = amount / index5;
        }
    }
    for (let index2 = 0; index2 < fieldHeight; index2++)
      for (let index3 = 0; index3 < fieldWidth; index3++) {
        const clampedValue = clamp((index3 + 0.5) / 2 - 0.5, 0, offset - 1.01);
        const clampedValue2 = clamp((index2 + 0.5) / 2 - 0.5, 0, offset2 - 1.01);
        const index4 = Math.floor(clampedValue) + offset * Math.floor(clampedValue2);
        const offset3 = clampedValue % 1;
        const offset4 = clampedValue2 % 1;
        const offset5 =
          (entry[index4] * (1 - offset3) + entry[index4 + 1] * offset3) * (1 - offset4) +
          (entry[index4 + offset] * (1 - offset3) + entry[index4 + offset + 1] * offset3) * offset4;
        bytes[4 * (index3 + index2 * fieldWidth) + index + 1] = Math.round(
          255 * Math.min(1, Math.sqrt(offset5 * 0.815)),
        );
      }
  }
  const texture = new DataTexture(bytes, fieldWidth, fieldHeight, RGBAFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
const conditionalLightsBegin = ShaderChunk.lights_fragment_begin
  .replace(
    "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )",
    "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )\n\tif ( roomPass < 0.5 ) {",
  )
  .replace(
    "\t#pragma unroll_loop_end\n#endif\n#if ( NUM_RECT_AREA_LIGHTS > 0 )",
    "\t#pragma unroll_loop_end\n\t}\n#endif\n#if ( NUM_RECT_AREA_LIGHTS > 0 )",
  )
  .replace(
    "#if ( NUM_HEMI_LIGHTS > 0 )",
    "#if ( NUM_HEMI_LIGHTS > 0 )\n\t\tif ( roomPass < 0.5 ) {",
  )
  .replace(
    "\t\t#pragma unroll_loop_end\n\t#endif\n#endif\n#if defined( RE_IndirectSpecular )",
    "\t\t#pragma unroll_loop_end\n\t\t}\n\t#endif\n#endif\n#if defined( RE_IndirectSpecular )",
  );
const conditionalLightsEnd = ShaderChunk.lights_fragment_end.replace(
  "RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
  "if ( roomPass < 0.5 ) RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
);
let roomField: DataTexture | undefined;
const shadedMaterials = new WeakSet<MeshStandardMaterial>();
function applySurfaceShaders(node: Object3D) {
  roomField ??= buildRoomField();
  node.traverse((node2: any) => {
    const material = node2.material as MeshStandardMaterial | undefined;
    if (!material?.isMeshStandardMaterial || shadedMaterials.has(material)) return;
    shadedMaterials.add(material);
    const value = materialFinishProfile(material);
    material.onBeforeCompile = (shader) => {
      if ((material as any).defines?.WINDOW_PANE) {
        applyLightUniforms(shader);
        shader.fragmentShader =
          `uniform float openView,roomPass;\n` +
          shader.fragmentShader
            .replace("#include <lights_fragment_begin>", conditionalLightsBegin)
            .replace("#include <lights_fragment_end>", conditionalLightsEnd)
            .replace(
              "#include <metalnessmap_fragment>",
              `
        #include <metalnessmap_fragment>
        if(openView>.5||roomPass<.5){roughnessFactor=.355;metalnessFactor=.025;}
      `,
            )
            .replace(
              "#include <opaque_fragment>",
              `
        if(openView>1.5){
          vec3 loc=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
          float shallow=1.-clamp(abs(dot(normalize(normal),vec3(0.,0.,1.))),0.,1.);
          float sky=smoothstep(.77,2.61,loc.y);
          float fresnel=pow(shallow,2.3);
          vec3 horizon=mix(vec3(.42,.52,.58),vec3(.946,1.028,1.14),sky);
          float lane=fract(.158*(loc.x+loc.z)+.066*loc.y);
          float glint=smoothstep(.21,.239,lane)*(1.-smoothstep(.241,.37,lane));
          outgoingLight=mix(outgoingLight,horizon,.84)+vec3(.25)*glint;
          diffuseColor.a=.102+.25*fresnel+.046*glint;
        }
        #include <opaque_fragment>
      `,
            );
        return;
      }
      assignReflectionUniforms(shader);
      applyLightUniforms(shader);
      const value2 = /^(both )?(linen |boucle |velvet |Knitted |pillow )/.test(material.name);
      const value3 =
        material.name === "Walls"
          ? 1
          : material.name === "Ceiling plaster"
            ? 2
            : material.name === "Section end"
              ? 3
              : 0;
      const matches = material.name.startsWith("Leaves ");
      const value4 =
        material.name === "Complexion"
          ? -1
          : material.name === "Chestnut"
            ? -2
            : material.name === "Iris"
              ? -3
              : 0;
      const value5 = material.name.startsWith("Limewash ")
        ? 1.142
        : material.name.startsWith("Woven fresco,Pearl")
          ? 1.071
          : material.name === "Quartz worktop"
            ? 1.038
            : material.name.startsWith("Knitted")
              ? 1.027
              : 1;
      shader.uniforms.bulb = {
        value:
          material.name === "Porcelain diffuser" ? 1 : material.name === "Opal ceiling glass" ? 0.493 : 0,
      };
      shader.uniforms.compose = { value: new Vector4(value2 ? 1 : 0, value3, matches ? 1 : value4, value5) };
      shader.uniforms.roomField = { value: roomField };
      shader.fragmentShader =
        finishUniformPrelude(value) +
        interiorLightChunk +
        `uniform vec4 compose;uniform sampler2D roomField;
` +
        shader.fragmentShader
          .replace("#include <lights_fragment_begin>", conditionalLightsBegin)
          .replace("#include <lights_fragment_end>", conditionalLightsEnd)
          .replace(
            "#include <aomap_fragment>",
            `
     #include <aomap_fragment>
     vec3 loc=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
     vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;
     vec3 field=texture2D(roomField,(loc.xz+vec2(.25,.15))/vec2(10.8,11.6)).rgb;
     float dt=min(abs(loc.y),abs(2.73-loc.y));
     float edge=(1.-smoothstep(0.,.43,dt));
     float softwall=(1.-smoothstep(.0,.51,field.r));
     float face=1.-abs(wn.y);
     float nearEdge=1.-.21*edge*face-.29*abs(wn.y)*softwall*(.51+.49*edge);
     nearEdge*=1.-.20*face*exp(-dt*21.)-.184*abs(wn.y)*exp(-field.r*22.)*edge;
     if(roomPass<.5){
       float day=min(1.,length(field.gb));
       float sidelight=dot(max(vec2(-wn.x,wn.z),vec2(0.)),field.gb);
       vec3 diffuse=vec3(.651,.646,.635)+vec3(.364,.411,.47)*day+vec3(.168,.209,.275)*sidelight;
       diffuse+=vec3(.13,.118,.098)*(1.-day)*(.5+.5*cos(loc.x*3.+loc.z*1.7));
       reflectedLight.indirectDiffuse*=diffuse*nearEdge;
       reflectedLight.directDiffuse*=mix(.72,.91,day)*nearEdge;
     }
     reflectedLight.indirectSpecular*=nearEdge;
     ${surfaceLightingChunk.replace("/* HIGHLIGHTS */", finishHighlightBlock(value))}
    `,
          );
    };
    material.customProgramCacheKey = () =>
      "petal-daylight-" + value + ((material as any).defines?.WINDOW_PANE ? "-pane" : "");
    material.needsUpdate = true;
  });
}

export { applySurfaceShaders };
