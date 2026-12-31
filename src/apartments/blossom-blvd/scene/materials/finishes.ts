import { Color, NoColorSpace, Vector2, type Path, type Shape } from "three";
import { PI, tau, clamp, lerp } from "../math.ts";
import { cachedPhotoTexture } from "../../design/artwork.ts";
import { rawImages, textures, seededRandom, mixHex, paintTexture, cachedTexture } from "./textures.ts";
import { cachedMaterial, matteMaterial, oakMaterial } from "./library.ts";
import { addBox, addPlane, addFlatPlane, roundedRectShape } from "../geometry/primitives.ts";
import { contactShadow } from "./contact-shadows.ts";
import { grainStrokes } from "../residence/decor.ts";

function plankOak() {
  function callback(input: string, width: number) {
    const texture = cachedTexture("Oiled boards " + input, () =>
      paintTexture(width, width, (context, width2, height) => {
        const callback2 = seededRandom(706);
        const width3 = width2 / 24;
        context.fillStyle = input === "color" ? "#957e68" : input === "rough" ? "#bababa" : "#8080ff";
        context.fillRect(0, 0, width2, height);
        for (let index = 0; index < 24; index++) {
          const x2 = index * width3;
          const value = Array.from(
            { length: 3 },
            (_entry, index2) => (index2 * height) / 3 + (callback2() * height) / 5.6,
          );
          for (let index2 = 0; index2 < 3; index2++) {
            const value2 = value[index2];
            const height2 = (index2 === 2 ? value[0] + height : value[index2 + 1]) - value2;
            const value3 = Math.floor(callback2() * 750);
            const value4 = Math.floor(callback2() * 112);
            const value5 = callback2();
            const value6 = callback2();
            const offset = 163 + value5 * 68;
            for (let value7 of [0, -height]) {
              const y2 = value2 + value7;
              if (input === "color") {
                context.drawImage(
                  rawImages.oak,
                  value3,
                  value4,
                  222,
                  900,
                  x2,
                  y2,
                  width3 + 0.35,
                  height2 + 0.33,
                );
                context.fillStyle = "rgba(248,228,207," + (0.057 + value5 * 0.328) + ")";
                context.fillRect(x2, y2, width3 + 0.1, height2);
                if (value6 < 0.5) {
                  context.fillStyle = "rgba(203,202,205," + (0.039 + 0.232 * value6) + ")";
                  context.fillRect(x2, y2, width3 + 0.08, height2);
                }
                context.fillStyle = "rgba(63,43,24,.52)";
                context.fillRect(x2, y2, 1.18, height2);
                context.fillRect(x2, y2, width3, 1.04);
                context.fillStyle = "rgba(249,235,216,.19)";
                context.fillRect(x2 + 1.23, y2 + 1.03, 0.98, height2);
              } else {
                if (input === "grain") {
                  context.drawImage(
                    rawImages.grain,
                    value3,
                    value4,
                    222,
                    900,
                    x2,
                    y2,
                    width3 + 0.35,
                    height2 + 0.33,
                  );
                  context.fillStyle = "#eb80ce";
                  context.fillRect(x2 - 0.34, y2, 0.68, height2);
                  context.fillStyle = "#1c80ce";
                  context.fillRect(x2 + 0.34, y2, 0.62, height2);
                  context.fillStyle = "#80c8ce";
                  context.fillRect(x2, y2 - 0.18, width3, 0.64);
                  context.fillStyle = "#8038ce";
                  context.fillRect(x2, y2 + 0.47, width3, 0.53);
                } else {
                  context.fillStyle = "rgb(" + [offset, offset, offset] + ")";
                  context.fillRect(x2, y2, width3 + 0.2, height2 + 0.1);
                  context.globalAlpha = 0.395;
                  context.drawImage(rawImages.oak, value3, value4, 222, 900, x2, y2, width3 + 0.1, height2);
                  context.globalAlpha = 1;
                  context.fillStyle = "#ffffff";
                  context.fillRect(x2, y2, 0.64, height2);
                  context.fillRect(x2, y2, width3, 0.56);
                }
              }
              if (y2 < height && y2 + height2 > 0) {
                grainStrokes(context, input, x2, y2, width3, height2, index * 3 + index2);
              }
            }
          }
        }
      }),
    );
    if (input !== "color") {
      texture.colorSpace = NoColorSpace;
    }
    return texture;
  }
  return cachedMaterial("Plank oak", {
    color: new Color(1.235, 1.289, 1.395),
    map: callback("color", 2048),
    roughness: 0.565,
    roughnessMap: callback("rough", 1024),
    normalMap: callback("grain", 1024),
    normalScale: new Vector2(0.213, 0.156),
  });
}
function marbleTexture(context: CanvasRenderingContext2D, width: number, height: number): void {
  const random = seededRandom(1089);
  const noise = noiseField(random);
  const image = context.createImageData(width, height);
  const pixels = image.data;
  for (let index = 0; index < height; index++)
    for (let index2 = 0; index2 < width; index2++) {
      const offset = index2 / width;
      const offset2 = index / height;
      const pixelIndex = 4 * (index * width + index2);
      const value = noise(offset * 5 + 15, offset2 * 5 + 47);
      const value2 = noise(offset * 33, offset2 * 36);
      const value3 = noise(offset * 139, offset2 * 127);
      const offset3 =
        0.095 * (value - 0.5) +
        0.026 * (noise(offset * 16, offset2 * 13) - 0.5) +
        0.011 * (value2 - 0.5) +
        0.004 * (value3 - 0.5) +
        0.0015 * random();
      const offset4 = offset - 0.624 * offset2 + offset3 + 0.115 * Math.sin(offset2 * 4.2 + 1.571);
      const offset5 = 0.774 * offset + 0.21 * offset2 + offset3 * 0.68 + 0.075 * Math.cos(offset * 4);
      const value4 = Math.min(
        Math.abs(offset4 - 0.237),
        Math.abs(offset4 - 0.613),
        Math.abs(offset4 + 0.173),
        Math.abs(offset5 - 0.737) * 1.55,
      );
      const value5 = Math.abs(offset4 - 0.222 - 0.081 * (noise(offset * 7, offset2 * 9) - 0.4));
      const offset6 =
        (0.21 + 0.92 * noise(9 + offset * 12, offset2 * 8)) *
        (0.65 + 0.35 * value2) *
        (38 / (1 + value4 * value4 * 375e3) +
          12 / (1 + value4 * value4 * 5800) +
          17 / (1 + value5 * value5 * 85e4));
      const offset7 = 236 + 15 * value + 7 * (value2 - 0.5) + 5 * (value3 - 0.5) + 4 * random();
      pixels[pixelIndex] = offset7 - offset6;
      pixels[pixelIndex + 1] = offset7 - 1 - offset6 * 0.95;
      pixels[pixelIndex + 2] = offset7 - 2.8 - offset6 * 0.92;
      pixels[pixelIndex + 3] = 255;
    }
  context.putImageData(image, 0, 0);
}
function veinedStone(color = "#ede9e3") {
  const texture = cachedTexture("calacatta", () => paintTexture(512, 512, marbleTexture));
  const material = cachedMaterial("Veined stone " + color, {
    color,
    map: texture,
    roughness: 0.244,
    bumpMap: texture,
    bumpScale: 113e-6,
  });
  material.userData.tile = 1.21;
  return material;
}
function tileMaterial(pattern: string) {
  const texture = cachedTexture("tile" + pattern, () =>
    paintTexture(512, 512, (context, width, height) => {
      const random = seededRandom(151);
      const offset = pattern === "hex";
      context.fillStyle = offset ? "#a7a39b" : "#c7c3bd";
      context.fillRect(0, 0, width, height);
      const offset2 = width / (offset ? 12 : 4);
      const offset3 = height / (offset ? 14 : 8);
      for (let index = -1; index <= height / offset3; index++)
        for (let index2 = -1; index2 <= width / offset2; index2++) {
          const offset4 = (index2 + (index % 2) * 0.5) * offset2;
          const offset5 = index * offset3;
          context.fillStyle = mixHex(offset ? "#d1cdc5" : "#ebe8e2", "#fffefb", random() * 0.78);
          if (offset) {
            context.beginPath();
            for (let index3 = 0; index3 < 6; index3++) {
              const offset6 = PI / 6 + (PI * index3) / 3;
              context.lineTo(
                offset4 + offset2 * 0.56 * Math.cos(offset6),
                offset5 + offset3 * 0.645 * Math.sin(offset6),
              );
            }
            context.closePath();
            context.fill();
          } else {
            context.fillRect(offset4 + 1, offset5 + 1, offset2 - 2, offset3 - 2);
            context.fillStyle = "rgba(255,255,255,.83)";
            context.fillRect(offset4 + 1, offset5 + 1, offset2 - 2, 1);
          }
        }
    }),
  );
  const material = cachedMaterial("Tile " + pattern, {
    map: texture,
    bumpMap: texture,
    bumpScale: 0.001,
    roughness: 0.34,
  });
  material.userData.tile = pattern === "hex" ? 0.89 : 1.03;
  return material;
}
function pillowMaterial(pattern: number, palette: string, color: string) {
  const offset = "pillow " + [pattern, palette, color];
  const callback = seededRandom(278);
  const color2 = color === "#48433e" ? "#353032" : color;
  const texture = cachedTexture(offset, () =>
    paintTexture(384, 384, (context) => {
      const width = 768;
      const height = 768;
      context.save();
      context.scale(0.5, 0.5);
      context.fillStyle = pattern === 0 ? color2 : palette;
      context.fillRect(0, 0, width, height);
      if (pattern === 0) {
        const ringColors = [
          mixHex(color2, palette, 0.42),
          mixHex(palette, color2, 0.215),
          palette,
          mixHex(palette, "#ffffff", 0.71),
        ];
        for (let index = -1; index <= 32; index++)
          for (let index2 = -1; index2 <= 35; index2++) {
            const offset2 = index * 24 + (index2 % 2) * 2 + callback() * 2;
            const offset3 = index2 * 22 + callback() * 1.9;
            const angle = -0.26 + callback() * 0.36;
            const c = Math.cos(angle) * 0.5;
            const s = Math.sin(angle) * 0.5;
            context.setTransform(c, s, -s, c, offset2 * 0.5, offset3 * 0.5);
            for (let index3 = 0; index3 < 4; index3++) {
              context.beginPath();
              context.ellipse(
                -index3 * 0.62,
                index3 * -0.78,
                10.3 - index3 * 0.87,
                10.76 - 1.4 * index3,
                0.07,
                0,
                tau,
              );
              context.fillStyle = ringColors[index3];
              context.fill();
            }
          }
      } else if (pattern === 1) {
        const heavyPath = new Path2D();
        const neutralPath = new Path2D();
        const basePath = new Path2D();
        for (let index = 0; index < height; index += 4)
          for (let index2 = -8; index2 < width + 4; index2 += 6) {
            const value = Math.abs((index2 % 96) - 48);
            const value2 = index2 % 96 < 48 ? 1 : -1;
            const offset2 = (index + value) % 128;
            const value3 =
              (offset2 < 37 && callback() > 0.3) ||
              (offset2 < 43 && offset2 > 38) ||
              (offset2 > 90 && offset2 < 97) ||
              (offset2 > 58 && offset2 < 63);
            const path = value3 ? heavyPath : callback() < 0.11 ? neutralPath : basePath;
            path.moveTo(index2, index);
            path.lineTo(index2 + 5, index - 4 * value2);
          }
        context.lineWidth = 1.7;
        context.strokeStyle = palette;
        context.stroke(basePath);
        context.strokeStyle = "#b7ad9e";
        context.stroke(neutralPath);
        context.lineWidth = 3.4;
        context.strokeStyle = color2;
        context.stroke(heavyPath);
      } else {
        context.fillStyle = color;
        for (let index = 0; index < width; index += 96) {
          context.fillRect(index, 0, 32, height);
          context.fillRect(index + 48, 0, 4, height);
        }
      }
      context.restore();
    }),
  );
  const material = cachedMaterial(offset, {
    map: texture,
    bumpMap: texture,
    bumpScale: 0.0018,
    roughness: 0.91,
  });
  material.userData.backing = pattern === 0 ? color2 : palette;
  return material;
}
function noiseField(random: () => number): (input: number, input2: number) => number {
  const value = Float32Array.from({ length: 65536 }, random);
  return (input: number, input2: number) => {
    const value2 = Math.floor(input);
    const value3 = Math.floor(input2);
    const index = ((value3 & 255) << 8) + (value2 & 255);
    let offset = input - value2;
    let offset2 = input2 - value3;
    offset *= offset * (3 - 2 * offset);
    offset2 *= offset2 * (3 - 2 * offset2);
    return lerp(
      lerp(value[index], value[(index + 1) & 65535], offset),
      lerp(value[(index + 256) & 65535], value[(index + 257) & 65535], offset),
      offset2,
    );
  };
}
function frescoRug(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: string,
  input2: string,
  input3: string,
  callback: () => number,
): void {
  const callback2 = noiseField(callback);
  const imageData = context.createImageData(width, height);
  const data = imageData.data;
  const transform = (input4: string) => [1, 3, 5].map((input5) => parseInt(input4.slice(input5, input5 + 2), 16));
  const [component, component2, component3] = [input, input2, input3].map(transform);
  const scaleX = 1024 / width;
  const scaleY = 896 / height;
  for (let index = 0; index < height; index++) {
    const value = callback();
    const offset = (callback() - 0.5) * 2.1;
    const sy = index * scaleY;
    for (let index2 = 0; index2 < width; index2++) {
      const offset2 = (index * width + index2) * 4;
      const sx = index2 * scaleX;
      const offset3 = sx + offset + 4 * callback2(sx / 47, sy / 61);
      const offset4 = sy + 3.1 * callback2(sx / 65 + 20, sy / 34);
      const value2 = callback2(offset3 * 0.32, offset4 * 0.64);
      const value3 = callback2(offset3 / 15, offset4 / 7);
      const value4 = callback2(offset3 / 13, offset4 / 56);
      const value5 = callback2(offset3 * 0.006, offset4 * 0.012);
      const offset5 =
        0.29 * callback2(offset3 * 0.029, offset4 * 0.021) +
        0.21 * value5 +
        0.175 * value3 +
        0.18 * value4 +
        0.12 * value2 +
        0.025 * value;
      const value6 = Math.abs(Math.sin(offset3 * 0.047) * Math.cos(offset4 * 0.039));
      const value7 = value6 > 0.8 || value6 < 0.123 ? 0.045 : 0;
      const clampedValue = clamp((offset5 - 0.439 + value7) * 4.12, -0.83, 0.84);
      const offset6 = callback() * 0.092 + 0.94;
      for (let index3 = 0; index3 < 3; index3++)
        data[offset2 + index3] =
          lerp(
            component[index3],
            clampedValue < 0 ? component3[index3] : component2[index3],
            Math.abs(clampedValue),
          ) * offset6;
      data[offset2 + 3] = 255;
    }
  }
  context.putImageData(imageData, 0, 0);
  for (let index = 0; index < 4000; index++) {
    context.globalAlpha = 0.17 + callback() * 0.29;
    context.fillStyle = callback() > 0.48 ? input2 : input3;
    context.fillRect(
      callback() * width,
      callback() * height,
      (0.35 + callback() * 1.41) / scaleX,
      (1 + callback() ** 2 * 22) / scaleY,
    );
  }
  context.globalAlpha = 1;
}
function rugWear(context: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const imageData = context.getImageData(0, 0, width, height);
  const data = imageData.data;
  const random = seededRandom(seed);
  const callback = noiseField(random);
  for (let index = 0; index < height; index++) {
    const offset = random() * 0.055 + 0.96;
    for (let index2 = 0; index2 < width; index2++) {
      const offset2 = (index * width + index2) * 4;
      const value = index2 % 3 === 0 && index % 2 === 0 ? 0.86 : 1;
      const offset3 = callback((index2 * 34) / width, (index * 30) / height) * 0.184 + random() * 0.105;
      const offset4 = (0.835 + random() * 0.28) * offset * value;
      for (let index3 = 0; index3 < 3; index3++)
        data[offset2 + index3] = Math.min(
          255,
          (data[offset2 + index3] * (1 - offset3) + offset3 * (248 - index3 * 7)) * offset4,
        );
    }
  }
  context.putImageData(imageData, 0, 0);
}
function rugMedallion(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  points: number,
  radius: number,
  color: string,
  accent: string,
): void {
  context.save();
  context.translate(x, y);
  context.fillStyle = color;
  context.beginPath();
  for (let index = 0; index < radius * 2; index++) {
    const offset = (index * PI) / radius;
    const offset2 = points * (index % 2 ? 0.56 : 1);
    context.lineTo(offset2 * Math.cos(offset), offset2 * Math.sin(offset));
  }
  context.closePath();
  context.fill();
  context.fillStyle = accent;
  context.beginPath();
  context.arc(0, 0, points * 0.325, 0, tau);
  context.fill();
  context.restore();
}
function rugTexture(pattern: string, palette: any, color: string | null | undefined) {
  if (pattern === "fresco" && !color && palette.name === "Pearl") return textures.silver;
  const offset = "rug " + [pattern, palette.name, color];
  return cachedTexture(offset, () =>
    paintTexture(512, 448, (context, texWidth, texHeight) => {
      const random = seededRandom(2324);
      const fillStyle = color || palette.rug;
      const ink = palette.ink;
      const ivory = palette.ivory;
      const pop = palette.pop;
      const width = 1024;
      const height = 896;
      function callback(x2: number, lineWidth: number, strokeStyle: string): void {
        context.lineWidth = lineWidth;
        context.strokeStyle = strokeStyle;
        context.strokeRect(x2, x2, width - 2 * x2, height - 2 * x2);
      }
      if (pattern === "fresco") {
        frescoRug(context, texWidth, texHeight, fillStyle, ivory, ink, random);
        context.save();
        context.scale(texWidth / width, texHeight / height);
        for (let side of [4, 7, 11, 14, 18, 24, 27]) {
          context.globalAlpha = 0.3 + random() * 0.5;
          callback(side, 1 + random() * 2, side % 2 ? ink : ivory);
        }
        context.globalAlpha = 1;
        context.restore();
      } else {
        context.save();
        context.scale(texWidth / width, texHeight / height);
        context.fillStyle = fillStyle;
        context.fillRect(0, 0, width, height);
        if (pattern === "spice") {
          context.fillStyle = ink;
          context.fillRect(37, 37, width - 74, height - 74);
          context.fillStyle = fillStyle;
          context.fillRect(112, 112, width - 224, height - 224);
          for (let side of [8, 17, 24, 37, 44, 93, 99, 107, 118, 126])
            callback(side, side === 37 || side === 107 ? 5 : 2.5, side % 2 ? ivory : pop);
          for (let index = 0; index < 17; index++)
            for (let index2 = 0; index2 < 20; index2++) {
              const offset2 = 67 + index2 * 46.8;
              const offset3 = 68 + index * 47.4;
              const value = index2 === 0 || index2 === 19 || index === 0 || index === 16;
              if (!(!value && (index2 === 1 || index2 === 18 || index === 1 || index === 15))) {
                rugMedallion(
                  context,
                  offset2,
                  offset3,
                  value ? 21 : 13,
                  value ? 8 : 5,
                  (index2 + index) % 2 ? pop : ivory,
                  value ? fillStyle : ink,
                );
                if (!value) {
                  rugMedallion(context, offset2 + 21, offset3 + 21, 6, 4, ivory, pop);
                }
              }
            }
          for (let value of [-1, 0, 1]) {
            const offset2 = width / 2 + value * 224;
            context.save();
            context.translate(offset2, height / 2);
            context.scale(0.81, 1.28);
            for (let [component, component2] of [
              [145, ivory],
              [133, ink],
              [109, pop],
              [102, fillStyle],
              [77, ink],
              [53, ivory],
              [34, pop],
            ] as Array<[number, string]>)
              rugMedallion(context, 0, 0, component, 8, component2, ink);
            context.restore();
          }
        } else if (pattern === "loop") {
          context.lineWidth = 57;
          for (let index = -1; index <= 6; index++)
            for (let index2 = -1; index2 <= 7; index2++) {
              context.strokeStyle = [palette.pop, ink, ivory, palette.accent][
                ((index2 + 5) * 3 + index + 3) % 4
              ];
              context.beginPath();
              const PI2 = index2 % 2 ? 0 : PI;
              context.arc(index2 * 150 + 70, index * 146 + 32, 75, PI2, PI2 + PI);
              context.stroke();
            }
          callback(8, 7, ivory);
        } else {
          callback(14, 5, ivory);
          callback(24, 2, ink);
          for (let x of [41, 52, width - 41, width - 52]) {
            context.fillStyle = ivory;
            context.fillRect(x, 0, 3, height);
          }
          for (let index = 1; index < 40; index++) {
            context.fillStyle = "rgba(255,250,234,.14)";
            context.fillRect(0, index * 23, width, 4);
          }
        }
        context.restore();
      }
      rugWear(context, texWidth, texHeight, 14);
    }),
  );
}
function rug(
  parent: any,
  pattern: string,
  palette: any,
  width: number,
  depth: number,
  color: string | null | undefined,
): void {
  const material = cachedMaterial("Woven " + [pattern, palette.name, color], {
    map: rugTexture(pattern, palette, color),
    roughness: 0.97,
    normalMap: textures.wool,
    normalScale: new Vector2(0.235, 0.235),
  });
  addBox(parent, matteMaterial(color || palette.rug), 0, 0.004, 0, width, 0.008, depth, 0.003);
  addFlatPlane(parent, material, 0, 0, width, depth, 0.0086);
  contactShadow(parent, 0, 0, width + 0.07, depth + 0.07, 0.001, 0.2, 34, 0.96);
}
const fillEllipse = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  fillStyle: string,
  rotation = 0,
): void => {
  context.fillStyle = fillStyle;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, rotation, 0, tau);
  context.fill();
};
function strokePolyline(
  context: CanvasRenderingContext2D,
  items: number[],
  strokeStyle: string,
  lineWidth: number,
): void {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = lineWidth;
  context.strokeStyle = strokeStyle;
  context.beginPath();
  for (let index = 0; index < items.length; index += 2) context.lineTo(items[index], items[index + 1]);
  context.stroke();
}
function artPrint(pattern: string, palette: any, color: string | null | undefined) {
  const offset = "paper " + [palette.name, pattern, color];
  return cachedTexture(offset, () =>
    paintTexture(
      384,
      486,
      (context, texWidth, texHeight) => {
        const width = 600;
        const height = 760;
        const callback = seededRandom(pattern.length * 208);
        const fillStyle = palette.ink;
        const ivory = palette.ivory;
        const color2 = color || palette.accent;
        const pop = palette.pop;
        context.save();
        context.scale(texWidth / width, texHeight / height);
        context.fillStyle = ivory;
        context.fillRect(0, 0, width, height);
        if (pattern === "profile") {
          context.fillStyle = color || "#eb9f95";
          context.fillRect(46, 55, 512, 650);
          context.fillStyle = "#fffefa";
          context.fill(
            new Path2D(
              "M174,322 C149,278 154,224 183,198 Q167,187 194,177 Q184,159 215,161 Q195,137 228,142 Q235,129 257,137 C299,84 371,102 408,131 Q444,140 422,166 Q449,181 414,190 L389,181 Q366,192 367,215 L380,242 L375,258 Q381,277 404,297 Q409,307 388,313 L388,329 L377,335 L388,345 L377,353 Q385,382 366,386 L321,384 Q306,408 327,429 Q353,450 368,457 Q406,471 428,512 Q438,536 420,563 L383,579 L373,626 L397,633 L396,653 L219,653 L217,630 L239,622 L227,584 C189,544 155,536 107,491 Q100,472 145,454 Q157,435 201,430 L239,403 L234,366 Q201,351 203,330 Q175,350 174,322 Z",
            ),
          );
          context.fillStyle = "#ebe9e2";
          context.fill(
            new Path2D("M230,570 Q265,586 383,578 L373,626 L343,626 L337,605 L254,605 L260,622 L239,622 Z"),
          );
        } else if (pattern === "leaves") {
          context.fillStyle = color || "#efcda5";
          context.fillRect(0, 0, width, height);
          context.fillStyle = "#3d5037";
          context.fill(
            new Path2D(
              "M542,818 C511,497 165,324 30,-95 C316,57 517,337 555,816 Z M392,810 Q64,732 -63,515 Q185,528 392,810 Z M307,257 Q434,155 674,199 Q502,273 307,257 Z",
            ),
          );
          context.fillStyle = "#687548";
          context.fill(
            new Path2D(
              "M508,607 Q420,232 30,-95 Q167,150 508,607 Z M392,810 Q156,597 -63,515 Q185,528 392,810 Z",
            ),
          );
          strokePolyline(context, [19, 12, 298, 295, 447, 494, 552, 770], "#bdac69", 4);
          strokePolyline(context, [0, 569, 198, 695, 305, 758], "#bfab71", 4);
        } else if (pattern === "still") {
          context.fillStyle = color2;
          context.fillRect(0, 0, width, height);
          context.fillStyle = pop;
          context.fillRect(0, 477, width, 289);
          for (let index = 0; index < 13; index++) {
            const offset2 = 75 + callback() * 450;
            const offset3 = 75 + callback() * 252;
            strokePolyline(context, [308, 460, offset2, offset3], fillStyle, 4);
            for (let index2 = 0; index2 < 5; index2++) {
              const offset4 = (index2 * tau) / 5;
              fillEllipse(
                context,
                offset2 + Math.sin(offset4) * 28,
                offset3 + Math.cos(offset4) * 28,
                16,
                32,
                index % 3 ? ivory : "#ea7564",
                -offset4,
              );
            }
            fillEllipse(context, offset2, offset3, 15, 15, "#e6a137");
          }
          fillEllipse(context, 297, 506, 113, 148, fillStyle);
          context.fillStyle = fillStyle;
          context.fillRect(216, 358, 162, 132);
          for (let index = 0; index < 11; index++)
            strokePolyline(
              context,
              [237 + index * 12, 388, 224 + index * 15, 500, 237 + index * 12, 589],
              ivory,
              2,
            );
          fillEllipse(context, 124, 592, 65, 54, "#ce4e33");
          fillEllipse(context, 458, 552, 72, 56, "#f3dca2", -0.37);
        } else if (pattern === "arcs") {
          context.fillStyle = fillStyle;
          context.fillRect(0, 0, width, height);
          for (let index = 0; index < 18; index++) {
            context.strokeStyle = index < 10 ? ivory : pop;
            context.lineWidth = 8;
            context.beginPath();
            context.arc(300, 370, 36 + 13 * index, PI, 2 * PI);
            context.lineTo(336 + 13 * index, 710);
            context.stroke();
          }
          fillEllipse(context, 196, 497, 95, 95, color2);
        } else if (pattern === "coast") {
          context.fillStyle = color || "#99b9bc";
          context.fillRect(0, 0, width, height);
          fillEllipse(context, 443, 215, 101, 101, "#fae5b6");
          for (let [component, fillStyle2] of [fillStyle, color2, "#f7d8b3", pop, ivory].entries()) {
            context.fillStyle = fillStyle2;
            context.beginPath();
            context.moveTo(0, 800);
            for (let index = 0; index < 20; index++)
              context.lineTo(
                index * 36,
                342 + Math.sin(component * 1.9 + index * 0.26) * 60 + component * 76 + callback() * 7,
              );
            context.lineTo(650, 800);
            context.closePath();
            context.fill();
          }
        } else if (pattern === "mural") {
          context.fillStyle = "#313f3b";
          context.fillRect(0, 0, width, height);
          for (let index = 0; index < 23; index++) {
            const offset2 = callback() * width;
            const offset3 = callback() * height;
            const offset4 = callback() * tau;
            const value = [color2, pop, "#698462", "#d6aa85", "#7a957b", "#e6ddaf"][
              Math.floor(callback() * 6)
            ];
            context.save();
            context.translate(offset2, offset3);
            context.rotate(offset4);
            strokePolyline(context, [0, 130, 0, -100], value, 3);
            for (let index2 = 0; index2 < 6; index2++)
              fillEllipse(
                context,
                index2 % 2 ? 34 : -34,
                85 - index2 * 32,
                52,
                12,
                value,
                index2 % 2 ? -0.59 : 0.59,
              );
            context.restore();
          }
        } else {
          context.save();
          context.translate(300, 380);
          context.rotate(-0.23);
          fillEllipse(context, -47, -122, 195, 164, color2);
          fillEllipse(context, 92, 156, 161, 183, pop, -0.45);
          fillEllipse(context, -172, 22, 109, 218, fillStyle, -0.15);
          context.lineWidth = 5;
          context.strokeStyle = ivory;
          for (let index = 0; index < 9; index++) {
            context.beginPath();
            context.ellipse(0, 46, 104 + index * 8, 268 + index * 6, 0.8, 0.2, 6);
            context.stroke();
          }
          context.restore();
        }
        context.restore();
        const imageData = context.getImageData(0, 0, texWidth, texHeight);
        for (let index = 0; index < imageData.data.length; index += 4) {
          const offset2 = callback() * 16 - 8;
          for (let index2 = 0; index2 < 3; index2++) imageData.data[index + index2] += offset2;
        }
        context.putImageData(imageData, 0, 0);
      },
      false,
    ),
  );
}
function limewashTexture() {
  return cachedTexture("Dune study", () =>
    paintTexture(
      768,
      256,
      (context, width, height) => {
        const callback = seededRandom(271);
        const gradient = context.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, "#eceae6");
        gradient.addColorStop(0.62, "#faf9f8");
        gradient.addColorStop(1, "#d6d3cc");
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
        for (let index = 0; index < 6; index++) {
          const offset = 2.2 + callback() * 1.77;
          const offset2 = callback() * 6;
          const offset3 = 0.408 + index * 0.052;
          const callback2 = (input: number) =>
            offset3 * height +
            15.5 * Math.sin(input * offset + offset2) +
            8.5 * Math.cos(input * 8 + index) +
            3 * Math.sin(input * 19 + offset2) +
            Math.sin(input * 91);
          context.beginPath();
          context.moveTo(0, height);
          for (let index2 = 0; index2 <= width; index2 += 2)
            context.lineTo(index2, callback2(index2 / width) + callback() * 2);
          context.lineTo(width, height);
          context.closePath();
          context.fillStyle = ["#c4bcb445", "#9d9b9542", "#bcb4ab59", "#d9d5ce94", "#9b9d9d46", "#8e897f34"][
            index
          ];
          context.fill();
          for (let index2 = 0; index2 < 240; index2++) {
            const x = callback() * width;
            context.fillStyle = "rgba(252,251,245," + (0.016 + callback() * 0.072) + ")";
            context.fillRect(
              x,
              callback2(x / width) + callback() * 16 - 6,
              1 + callback() * 76,
              callback() * 1.8,
            );
          }
        }
        for (let index = 0; index < 4500; index++) {
          context.fillStyle = callback() > 0.5 ? "#5d59510b" : "#fffffa16";
          context.fillRect(callback() * width, callback() * height, callback() * 36, callback() * 1.6);
        }
      },
      false,
    ),
  );
}
function artFrame(
  parent: any,
  pattern: string,
  palette: any,
  width: number,
  height: number,
  color: string | null | undefined,
  photoDataUrl?: string,
): void {
  const texture = photoDataUrl ? cachedPhotoTexture(photoDataUrl) : undefined;
  if (pattern === "horizon" && !texture) {
    const material3 = cachedMaterial("Limewash " + [palette.name, color], {
      color: color || (palette.name === "Pearl" ? "#d6d5ce" : mixHex(palette.wall, palette.ink, 0.29)),
      map: limewashTexture(),
      roughness: 0.964,
      normalMap: textures.cotton,
      normalScale: new Vector2(0.14, 0.11),
    });
    addBox(parent, matteMaterial("#8c765a", 0.442, 0.43), 0, 0, 0, width, height, 0.036, 0.003);
    addBox(parent, material3, 0, 0, 0.011, width - 0.017, height - 0.017, 0.019, 0.0022, 2);
    return;
  }
  const map = texture?.map || artPrint(pattern, palette, color);
  const material = cachedMaterial(
    texture ? "Framed print " + map.id : "Art " + [pattern, palette.name, color],
    { map, roughness: 0.81 },
  );
  const color2 = texture ? color || palette.wood : pattern === "profile" ? "#c5bcb0" : palette.wood;
  const material2 =
    pattern === "profile"
      ? matteMaterial("#dedbd5", 0.41, 0.32)
      : pattern === "leaves"
        ? matteMaterial("#af9158", 0.46, 0.51)
        : oakMaterial(color2);
  addBox(parent, material2, 0, 0, 0, width, height, 0.038, 0.004);
  for (let value2 of [-1, 1]) {
    addBox(parent, material2, 0, value2 * (height * 0.5 - 0.006), 0.021, width, 0.012, 0.019, 0.002);
    addBox(parent, material2, value2 * (width * 0.5 - 0.006), 0, 0.021, 0.012, height, 0.019, 0.002);
  }
  addBox(parent, "#fdfbf5", 0, 0, 0.018, width - 0.034, height - 0.034, 0.006, 0.002);
  const value = pattern === "mural" ? 0.02 : pattern === "profile" ? 0.145 : 0.062;
  let width2 = width * (1 - value * 2);
  let height2 = height * (1 - value * 2);
  if (texture) {
    width2 = Math.min(width2, height2 * texture.aspect);
    height2 = width2 / texture.aspect;
  }
  addPlane(parent, material, 0, 0, 0.022, width2, height2);
}
const polishedNickel = () =>
  cachedMaterial("Polished nickel", { color: "#e6e6e3", metalness: 0.965, roughness: 0.136 });
const darkMetal = () => matteMaterial("#383b3a", 0.423, 0.51);
function grainTexture(cacheKey: string, brushed: boolean) {
  return cachedTexture(cacheKey, () =>
    paintTexture(512, 512, (context, width, height) => {
      const callback = seededRandom(66);
      const imageData = context.createImageData(width, height);
      for (let index = 0; index < height; index++) {
        const value = callback();
        for (let index2 = 0; index2 < width; index2++) {
          const index3 = (index * width + index2) * 4;
          const value2 = brushed
            ? 222 + value * 26 + callback() * 14
            : 238 + callback() * 20 - (callback() > 0.963 ? callback() * 48 : 0);
          imageData.data[index3] = imageData.data[index3 + 1] = imageData.data[index3 + 2] = value2;
          imageData.data[index3 + 3] = 255;
        }
      }
      context.putImageData(imageData, 0, 0);
    }),
  );
}
function quartzWorktop() {
  const texture = grainTexture("Quartz crystals", false);
  return cachedMaterial("Quartz worktop", {
    map: texture,
    color: "#b2b1ad",
    roughness: 0.226,
    metalness: 0.026,
    bumpMap: texture,
    bumpScale: 116e-6,
  });
}
function brushedAppliance() {
  const texture = grainTexture("Brushed grain", true);
  return cachedMaterial("Brushed appliance", {
    map: texture,
    color: "#d9d9d5",
    roughness: 0.301,
    metalness: 0.79,
    bumpMap: texture,
    bumpScale: 82e-6,
  });
}
function roundedRectPoints(
  width: number,
  height: number,
  radius: number,
  offsetX: number,
  offsetY: number,
): Array<[number, number]> {
  const points = roundedRectShape(width, height, radius).getPoints(11);
  points.pop();
  return points.map((point) => [point.x + offsetX, point.y + offsetY]);
}
function closedPath<T extends Shape | Path>(path: T, points: Array<[number, number]>): T {
  path.moveTo(...points[0]);
  for (let point of points.slice(1)) path.lineTo(...point);
  path.closePath();
  return path;
}

export {
  plankOak,
  veinedStone,
  tileMaterial,
  pillowMaterial,
  rug,
  artFrame,
  polishedNickel,
  darkMetal,
  grainTexture,
  quartzWorktop,
  brushedAppliance,
  roundedRectPoints,
  closedPath,
};
