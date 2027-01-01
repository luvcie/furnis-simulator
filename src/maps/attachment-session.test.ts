import { expect, test } from "bun:test";
import { attachmentLockName, openAttachmentSession } from "./attachment-session.ts";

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
