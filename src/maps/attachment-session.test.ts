import { expect, test } from "bun:test";
import { attachmentLockName, openAttachmentSession } from "./attachment-session.ts";
import { readMapForCleanup } from "./storage.ts";

test("the apartment session waits for the shared lock and releases it on close", async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, "locks");
  let grant!: () => void;
  const waiting = new Promise<void>(resolve => { grant = resolve; });
  let name = "";
  let released = false;
  const locks = {
    async request(key: string, options: LockOptions, run: () => Promise<void>) {
      if (options.mode !== "shared") return;
      name = key;
      await waiting;
      await run();
      released = true;
    },
  };
  Object.defineProperty(navigator, "locks", { configurable: true, value: locks });
  try {
    let ready = false;
    const opening = openAttachmentSession(null).then(session => {
      ready = true;
      return session!;
    });
    await Bun.sleep(0);
    expect(ready).toBeFalse();
    grant();
    const session = await opening;
    expect(name).toBe(attachmentLockName(session.map.id));
    expect(released).toBeFalse();
    session.close();
    await Promise.resolve();
    expect(released).toBeTrue();
  } finally {
    if (original) Object.defineProperty(navigator, "locks", original);
    else Reflect.deleteProperty(navigator, "locks");
  }
});

test("attachment cleanup distinguishes missing plans from unreadable storage", () => {
  for (const raw of [null, "[]", '[{"id":"other","walls":[]}]']) {
    expect(readMapForCleanup("home", { getItem: () => raw })).toBeNull();
  }
  for (const raw of ["{", "null", '[{"id":"home"}]']) {
    expect(() => readMapForCleanup("home", { getItem: () => raw })).toThrow();
  }
  expect(() => readMapForCleanup("home", { getItem() { throw new Error("Unavailable"); } })).toThrow("Unavailable");
  const saved = { id: "home", walls: [], furniture: [{ kind: "desk", id: "desk", x: 0, z: 0 }] };
  expect(readMapForCleanup("home", { getItem: () => JSON.stringify([saved]) })?.furniture[0].id).toBe("desk");
});
