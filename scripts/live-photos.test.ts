import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { jpeg, oversizedJpeg } from "./jpeg-fixture.ts";

test("live MCP scopes reads and suggestions to one local share and revokes it on close", async () => {
  const listener = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const port = String(listener.port);
  listener.stop();
  const child = spawn(process.execPath, [join(import.meta.dir, "mcp.ts"), "--live"], {
    env: { ...process.env, FURNIS_MCP_PORT: port, PORT: "8765" },
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function rpc(method: string, params: object) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n");
    const line = await lines.next();
    if (line.done) throw new Error("Live server stopped.");
    const reply = JSON.parse(line.value);
    expect(reply.id).toBe(id);
    return reply.result;
  }
  const call = (name: string, args: object = {}) => rpc("tools/call", { name, arguments: args });
  const url = `ws://127.0.0.1:${port}/photos`;
  const context = { location: "Bedroom", photoCount: 2, destination: {
    name: "Desk", width: 1.2, depth: 0.6, round: false, existing: ["Keyboard"],
  } };
  const items = [{ label: "Notebook", kind: "book", confidence: "high" }];
  let received = false;
  function connect(viewOnly = false) {
    // The browser DOM declaration omits Bun’s custom headers overload.
    const Client = WebSocket as typeof WebSocket & (new (url: string, options: Bun.WebSocketOptions) => WebSocket);
    const socket = new Client(url, { headers: { Origin: "http://127.0.0.1:8765" } });
    return new Promise<WebSocket>((resolve, reject) => {
      socket.onopen = () => socket.send(JSON.stringify({ ...context, destination: viewOnly ? undefined : context.destination }));
      socket.onclose = () => reject(new Error("Could not share photos."));
      socket.onmessage = event => {
        if (event.data === "ready") return resolve(socket);
        const command = JSON.parse(event.data);
        if (command.number) socket.send(command.number === 1 ? Buffer.from(jpeg, "base64") : oversizedJpeg());
        else {
          received = JSON.stringify(command.items) === JSON.stringify(items);
          socket.send("received");
        }
      };
    });
  }
  try {
    await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    expect((await call("get_photo_context")).isError).toBeTrue();
    const wrongOrigin = await fetch(url.replace("ws:", "http:"), { headers: { origin: "https://example.com" } });
    expect(wrongOrigin.status).toBe(403);
    const socket = await connect();
    await expect(connect()).rejects.toThrow("Could not share");
    const current = JSON.parse((await call("get_photo_context")).content[0].text);
    expect(current).toMatchObject(context);
    const { sessionId } = current;
    expect((await call("read_photo", { sessionId, number: 3 })).isError).toBeTrue();
    expect((await call("read_photo", { sessionId, number: 1 })).content[0].data).toBe(jpeg);
    expect((await call("read_photo", { sessionId, number: 2 })).isError).toBeTrue();
    expect((await call("propose_items", { sessionId, items: [{ ...items[0], modelId: "private" }] })).isError).toBeTrue();
    expect((await call("propose_items", { sessionId, items })).isError).toBeFalsy();
    expect(received).toBeTrue();
    await new Promise<void>(resolve => { socket.onclose = () => resolve(); socket.close(); });
    const room = await connect(true);
    expect((await call("read_photo", { sessionId, number: 1 })).isError).toBeTrue();
    const next = JSON.parse((await call("get_photo_context")).content[0].text);
    expect((await call("propose_items", { sessionId: next.sessionId, items })).isError).toBeTrue();
    room.close();
  } finally {
    child.kill();
  }
}, 15000);
