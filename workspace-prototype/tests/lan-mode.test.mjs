import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createConnection } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createGuestApi, isAllowedGuestClient, isPrivateLan } from "../guest-api.mjs";

test("isPrivateLan and isAllowedGuestClient enforce opt-in private-only LAN access", () => {
  assert.equal(isPrivateLan("192.168.1.42"), true);
  assert.equal(isPrivateLan("10.90.0.35"), true);
  assert.equal(isPrivateLan("172.16.5.10"), true);
  assert.equal(isPrivateLan("169.254.10.20"), true);
  assert.equal(isPrivateLan("::ffff:192.168.0.5"), true);
  assert.equal(isPrivateLan("8.8.8.8"), false);
  assert.equal(isPrivateLan("172.32.0.1"), false);

  assert.equal(isAllowedGuestClient("127.0.0.1", false), true);
  assert.equal(isAllowedGuestClient("192.168.1.42", false), false);
  assert.equal(isAllowedGuestClient("192.168.1.42", true), true);
  assert.equal(isAllowedGuestClient("8.8.8.8", true), false);
});

test("display WebSocket proxy upgrades running card to loopback upstream and drops unknown card", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "postcard-lan-test-"));
  const prevData = process.env.POSTCARD_VM_DATA;
  process.env.POSTCARD_VM_DATA = tempDir;

  const upstream = createServer();
  const upstreamSockets = new Set();
  upstream.on("upgrade", (req, socket) => {
    upstreamSockets.add(socket);
    socket.once("close", () => upstreamSockets.delete(socket));
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n",
    );
    socket.on("data", (chunk) => socket.write(chunk));
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = upstream.address().port;

  const guestApi = createGuestApi();
  guestApi.registerTestGuest("linux", { websocketPort: upstreamPort });

  const proxyServer = createServer(guestApi);
  proxyServer.on("upgrade", (req, socket, head) => {
    if (!guestApi.handleDisplayUpgrade(req, socket, head)) {
      socket.destroy();
    }
  });
  await new Promise((resolve) => proxyServer.listen(0, "127.0.0.1", resolve));
  const proxyPort = proxyServer.address().port;

  try {
    // 1. Running card proxies 101 handshake and payload echo
    const echoResult = await new Promise((resolve, reject) => {
      const client = createConnection({ host: "127.0.0.1", port: proxyPort });
      let buffer = "";
      client.on("connect", () => {
        client.write(
          `GET /api/guest/display/linux HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`,
        );
      });
      client.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        if (buffer.includes("101 Switching Protocols") && !buffer.includes("PING-LAN")) {
          client.write("PING-LAN");
        }
        if (buffer.includes("PING-LAN")) {
          client.destroy();
          resolve(buffer);
        }
      });
      client.on("error", reject);
    });
    assert.match(echoResult, /101 Switching Protocols/);
    assert.match(echoResult, /PING-LAN/);

    // 2. Unknown card closes with no 101 upgrade
    const unknownClosed = await new Promise((resolve) => {
      const client = createConnection({ host: "127.0.0.1", port: proxyPort });
      let data = "";
      client.on("connect", () => {
        client.write(
          `GET /api/guest/display/unknown-card HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n`,
        );
      });
      client.on("data", (chunk) => {
        data += chunk.toString("utf8");
      });
      client.on("close", () => resolve(data));
      client.on("error", () => resolve(data));
    });
    assert.equal(unknownClosed, "");
  } finally {
    for (const s of upstreamSockets) s.destroy();
    proxyServer.closeAllConnections?.();
    upstream.closeAllConnections?.();
    await Promise.all([
      proxyServer.listening ? new Promise((resolve) => proxyServer.close(() => resolve())) : Promise.resolve(),
      upstream.listening ? new Promise((resolve) => upstream.close(() => resolve())) : Promise.resolve(),
    ]);
    if (prevData === undefined) delete process.env.POSTCARD_VM_DATA;
    else process.env.POSTCARD_VM_DATA = prevData;
    await rm(tempDir, { recursive: true, force: true });
  }
});
