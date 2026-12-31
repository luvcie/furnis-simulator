import { Data3DTexture, LinearFilter, type Object3D, Vector3 } from "three";
import { wallRects } from "../shell.ts";

const lampFieldWidth = 110;
const lampFieldHeight = 30;
const lampFieldDepth = 120;
const lampFieldData = new Uint8Array(lampFieldWidth * lampFieldHeight * lampFieldDepth * 4);
const lampFieldTexture = new Data3DTexture(lampFieldData, lampFieldWidth, lampFieldHeight, lampFieldDepth);
lampFieldTexture.minFilter = lampFieldTexture.magFilter = LinearFilter;
lampFieldTexture.needsUpdate = true;
const lampFieldUniform = { value: lampFieldTexture };
function bakeLampField(architecture: Object3D, furniture: Object3D) {
  lampFieldData.fill(0);
  const worldPosition = new Vector3();
  function addLight(node: Object3D) {
    const lumens = node.userData.lumens;
    if (!lumens) return;
    worldPosition.setFromMatrixPosition(node.matrixWorld);
    const { x: x2, y: y2, z } = worldPosition;
    const amount = 1.12;
    const wallRects2 = wallRects.filter(
      ([wallRect, wallRect2, wallRect3, wallRect4]) =>
        x2 > wallRect - amount && x2 < wallRect3 + amount && z > wallRect2 - amount && z < wallRect4 + amount,
    );
    const value = Math.round((x2 + 0.236) * 10);
    const value2 = Math.round((y2 + 0.05) * 10);
    const value3 = Math.round((z + 0.246) * 10);
    for (let index = Math.max(0, value3 - 12); index < Math.min(lampFieldDepth, value3 + 12); index++) {
      const offset = z - ((index + 0.5) * 0.1 - 0.246);
      for (let index2 = Math.max(0, value - 12); index2 < Math.min(lampFieldWidth, value + 12); index2++) {
        const offset2 = x2 - ((index2 + 0.5) * 0.1 - 0.236);
        const offset3 = offset2 * offset2 + offset * offset;
        if (offset3 >= amount * amount) continue;
        let value4 = false;
        for (let [wallRects22, wallRects23, wallRects24, wallRects25] of wallRects2) {
          const offset4 = (x2 - wallRects22) / (offset2 || 1e-4);
          const offset5 = (x2 - wallRects24) / (offset2 || 1e-4);
          const offset6 = (z - wallRects23) / (offset || 1e-4);
          const offset7 = (z - wallRects25) / (offset || 1e-4);
          if (
            Math.max(0.003, Math.min(offset4, offset5), Math.min(offset6, offset7)) <
            Math.min(0.965, Math.max(offset4, offset5), Math.max(offset6, offset7))
          ) {
            value4 = true;
            break;
          }
        }
        if (!value4)
          for (
            let index3 = Math.max(0, value2 - 12);
            index3 < Math.min(lampFieldHeight, value2 + 12);
            index3++
          ) {
            const offset4 = y2 - index3 * 0.1;
            const offset5 = offset3 + offset4 * offset4;
            if (offset5 > amount * amount) continue;
            const offset6 = 4 * ((index * lampFieldHeight + index3) * lampFieldWidth + index2);
            const offset7 = (lumens * 235e-6 * (1 - offset5 / (amount * amount)) ** 2) / (offset5 + 0.044);
            const offset8 = lampFieldData[offset6 + 3] / 192;
            const offset9 = 1 / Math.sqrt(offset5 + 0.003);
            for (let [component, component2] of [
              [0, offset2],
              [1, offset4],
              [2, offset],
            ]) {
              const offset10 =
                ((lampFieldData[offset6 + component] - 128) * offset8 +
                  component2 * offset9 * offset7 * 126) /
                (offset8 + offset7);
              lampFieldData[offset6 + component] = Math.round(128 + offset10);
            }
            lampFieldData[offset6 + 3] = Math.min(255, Math.round(192 * (offset7 + offset8)));
          }
      }
    }
  }
  architecture.traverse(addLight);
  furniture.traverse(addLight);
  lampFieldTexture.needsUpdate = true;
}
const lampContributionGlsl = `
    vec3 lampUV=(loc+geometric*.061+vec3(.236,.05,.246))/vec3(11.,3.,12.);
    vec4 pool=texture(lampField,lampUV);
    vec3 lampDir=2.*pool.rgb-1.;
    float exposureLamp=mix(.18,1.14,late);
    vec3 amber=mix(vec3(1.,.78,.549),vec3(1.,.612,.294),late);
    roomFlux+=amber*(exposureLamp*pool.a*(.26+1.08*max(.0,dot(wn,lampDir))))*mix(vec3(1.),visibility,.53);
    if(bulb>.5){
       totalEmissiveRadiance=mix(vec3(1.25,1.05,.778),vec3(4.9,3.11,1.464),late)*bulb;
       totalEmissiveRadiance*=.68+.32*view;
    }
`;

export { lampFieldUniform, bakeLampField, lampContributionGlsl };
