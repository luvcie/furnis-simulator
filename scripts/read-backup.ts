import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { backupLimits } from "../src/photos/backup.ts";

export async function readBackup(path: string) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    const size = info.size;
    if (!info.isFile() || size > backupLimits.bytes) throw new Error("Choose a Furnis JSON file up to 64 MiB.");
    const buffer = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error("The backup changed while it was being read.");
    return JSON.parse(buffer.toString("utf8", 0, size));
  } finally {
    await file.close();
  }
}
