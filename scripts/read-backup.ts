import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { backupLimits } from "../src/photos/backup.ts";

/** Read from the same descriptor we checked, with one extra byte to detect growth. */
export async function readBoundedFile(path: string, limit: number, message: string) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    const size = info.size;
    if (!info.isFile() || size > limit) throw new Error(message);
    const buffer = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error("The file changed while it was being read.");
    return buffer.subarray(0, size);
  } finally {
    await file.close();
  }
}

export async function readBackup(path: string) {
  const bytes = await readBoundedFile(path, backupLimits.bytes, "Choose a Furnis JSON file up to 64 MiB.");
  return JSON.parse(bytes.toString("utf8"));
}
