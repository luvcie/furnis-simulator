/** Check dimensions before giving untrusted bytes to a decoder. */
export function rasterSize(data: DataView, type: string) {
  if (type === "image/png" && data.byteLength >= 24 && data.getUint32(0) === 0x89504e47 &&
      data.getUint32(4) === 0x0d0a1a0a && data.getUint32(12) === 0x49484452) {
    return [data.getUint32(16), data.getUint32(20)];
  }
  if (type === "image/jpeg" && data.byteLength > 4 && data.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 <= data.byteLength && data.getUint8(i) === 0xff;) {
      if (data.getUint8(i + 1) === 0xff) { i++; continue; }
      const marker = data.getUint8(i + 1);
      const length = data.getUint16(i + 2);
      if (length < 2 || i + 2 + length > data.byteLength || marker === 0xda) break;
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return [data.getUint16(i + 7), data.getUint16(i + 5)];
      }
      i += 2 + length;
    }
  }
  return [0, 0];
}

function checkSize(width: number, height: number) {
  if (!width || !height) throw new Error("Cannot read photo dimensions. Try a JPEG or PNG.");
  if (width > 16384 || height > 16384 || width * height > 50_000_000) {
    throw new Error("Choose a photo up to 50 megapixels and 16,384 pixels per side.");
  }
}

function tag(data: DataView, offset: number) {
  return String.fromCharCode(...new Uint8Array(data.buffer, data.byteOffset + offset, 4));
}

function checkWebP(data: DataView) {
  if (data.byteLength < 30 || tag(data, 0) !== "RIFF" || tag(data, 8) !== "WEBP") return false;
  switch (tag(data, 12)) {
    case "VP8X":
      checkSize(1 + (data.getUint32(24, true) & 0xffffff), 1 + (data.getUint32(26, true) >>> 8));
      break;
    case "VP8L": {
      if (data.getUint8(20) !== 0x2f) return false;
      const bits = data.getUint32(21, true);
      checkSize(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
      break;
    }
    case "VP8 ":
      checkSize(data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff);
      break;
    default: return false;
  }
  return true;
}

// HEIF and AVIF store image dimensions in ispe boxes, including separate tiles and previews.
function checkImageProperties(data: DataView, start: number, end: number, depth = 0): boolean {
  let found = false;
  for (let pos = start; pos + 8 <= end;) {
    const size = data.getUint32(pos);
    const header = size === 1 ? 16 : 8;
    if (pos + header > end) return false;
    const length = size === 1 ? Number(data.getBigUint64(pos + 8)) : size || end - pos;
    if (length < header || length > end - pos) return false;
    const type = tag(data, pos + 4);
    const payload = pos + header;
    if (type === ["meta", "iprp", "ipco"][depth]) {
      const offset = payload + (depth === 0 ? 4 : 0);
      if (!checkImageProperties(data, offset, pos + length, depth + 1)) return false;
      found = true;
    } else if (depth === 3 && type === "ispe") {
      if (length < header + 12) return false;
      checkSize(data.getUint32(payload + 4), data.getUint32(payload + 8));
      found = true;
    }
    pos += length;
  }
  return found;
}

export async function checkPhotoSize(file: Blob) {
  const container = ["image/avif", "image/heic", "image/heif"].includes(file.type);
  const bytes = container || file.type === "image/jpeg" ? file : file.slice(0, 32);
  const data = new DataView(await bytes.arrayBuffer());
  if (container && data.byteLength >= 12 && tag(data, 4) === "ftyp" &&
      checkImageProperties(data, 0, data.byteLength)) return;
  if (file.type === "image/webp" && checkWebP(data)) return;
  const [width, height] = rasterSize(data, file.type);
  checkSize(width, height);
}
