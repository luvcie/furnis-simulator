import type { Object3D } from "three";
import { windowSpans } from "../shell.ts";

const windowUniforms = {
  throughGlass: { value: 0 },
  visibleBays: { value: new Float32Array(windowSpans.length) },
};
const facadePlane = { west: -0.102, south: 11.373 };
const facadeInset = 0.045;
function applyWindowVisibility(node: Object3D, mode: string, items: Object3D[]) {
  const framed = mode === "third";
  windowUniforms.throughGlass.value = framed ? 1 : 0;
  const value = windowUniforms.visibleBays.value;
  for (let index = 0; index < items.length; index++) value[index] = Number(items[index].visible);
  node.visible = mode === "first" || (framed && value.includes(1));
  node.userData.framed = framed;
}
function windowClipGlsl(index: "west" | "south"): string {
  const offset = index === "west";
  const value = offset ? "x" : "z";
  const value2 = offset ? "z" : "x";
  const value3 = offset ? ">" : "<";
  const value4 = offset ? "<" : ">";
  const value5 = (facadePlane[index] + (offset ? -facadeInset : facadeInset)).toFixed(5);
  const windowSpans2 = windowSpans
    .map(([windowSpan, windowSpan2, windowSpan3], index2) =>
      windowSpan === index
        ? "(visibleBays[" +
          index2 +
          "]>0.5 && q." +
          value2 +
          ">" +
          windowSpan2.toFixed(4) +
          " && q." +
          value2 +
          "<" +
          windowSpan3.toFixed(4) +
          ")"
        : "",
    )
    .filter(Boolean);
  return `
   if(eye.${value}${value3}${value5} && endPoint.${value}${value4}${value5}){
     vec3 q=mix(eye,endPoint,(${value5}-eye.${value})/(endPoint.${value}-eye.${value}));
     if(q.y>.803 && q.y<2.595 && (${windowSpans2.join("||")}))return true;
   }`;
}
const outsideVisibilityGlsl = `
 uniform float throughGlass;
 uniform highp float visibleBays[${windowSpans.length}];
 bool visibleOutside(vec3 eye,vec3 endPoint){
   if(throughGlass<.5)return true;
   ${windowClipGlsl("west")}
   ${windowClipGlsl("south")}
   return false;
 }
`;

export { windowUniforms, facadePlane, facadeInset, applyWindowVisibility, outsideVisibilityGlsl };
