// A single black pixel, using the same JPEG data URL format as the gallery.
export const jpeg = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";

export function oversizedJpeg() {
  const large = Buffer.from(jpeg, "base64");
  const frame = large.indexOf(Buffer.from([0xff, 0xc0]));
  large.writeUInt16BE(8000, frame + 5);
  large.writeUInt16BE(8000, frame + 7);
  return large;
}
