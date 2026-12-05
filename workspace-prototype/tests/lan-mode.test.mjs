import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createConnection } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";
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

test("phone pairing issues scoped sessionId and /ws/phone upgrades with HELLO envelope", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "postcard-phone-pair-"));
  const prevData = process.env.POSTCARD_VM_DATA;
  process.env.POSTCARD_VM_DATA = tempDir;

  const guestApi = createGuestApi();
  const server = createServer(guestApi);
  server.on("upgrade", (req, socket) => {
    if (!guestApi.handlePhoneUpgrade(req, socket)) {
      socket.destroy();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const pairRes = await fetch(`http://127.0.0.1:${port}/api/phone/pair`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scope: "SCOPE_ADMIN" }),
    });
    assert.equal(pairRes.status, 200);
    const pair = await pairRes.json();
    assert.equal(pair.scope, "SCOPE_ADMIN");
    assert.ok(pair.sessionId);

    const helloText = await new Promise((resolve, reject) => {
      const sock = createConnection({ host: "127.0.0.1", port });
      let raw = "";
      sock.on("connect", () => {
        sock.write(
          `GET /ws/phone?sessionId=${pair.sessionId} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`,
        );
      });
      sock.on("data", (chunk) => {
        raw += chunk.toString("latin1");
        if (raw.includes("HELLO")) {
          sock.destroy();
          resolve(raw);
        }
      });
      sock.on("error", reject);
    });
    assert.match(helloText, /101 Switching Protocols/);
    assert.match(helloText, /"type":"HELLO"/);

    const revokeRes = await fetch(`http://127.0.0.1:${port}/api/phone/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: pair.sessionId }),
    });
    assert.equal(revokeRes.status, 200);
    assert.equal((await revokeRes.json()).revoked, true);
  } finally {
    server.closeAllConnections?.();
    if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
    if (prevData === undefined) delete process.env.POSTCARD_VM_DATA;
    else process.env.POSTCARD_VM_DATA = prevData;
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("pocket-node helpers parse smart clipboard OTP/SSH keys and compute haptic detents", async () => {
  const source = await readFile(new URL("../src/pocket-node.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  assert.deepEqual(mod.parseSmartClipboardText("Code: 482910"), { kind: "otp", value: "482910", label: "OTP 482910" });
  assert.equal(mod.parseSmartClipboardText("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITest user@phone")?.kind, "ssh-key");
  assert.equal(mod.parseSmartClipboardText("https://192.168.1.10:5173")?.kind, "url");
  assert.deepEqual(mod.computeHapticDetent(52, 48), { snapped: true, remainder: 4 });
  assert.deepEqual(mod.computeHapticDetent(20, 48), { snapped: false, remainder: 20 });
});

test("War Room phone role, MCP approval gate, and reverse frame relay work over /ws/phone", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "postcard-phone-m5-"));
  const prevData = process.env.POSTCARD_VM_DATA;
  process.env.POSTCARD_VM_DATA = tempDir;

  const guestApi = createGuestApi();
  const server = createServer(guestApi);
  server.on("upgrade", (req, socket) => {
    if (!guestApi.handlePhoneUpgrade(req, socket)) socket.destroy();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    const pairRes = await fetch(`http://127.0.0.1:${port}/api/phone/pair`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scope: "SCOPE_ADMIN", role: "workbench" }),
    });
    const pair = await pairRes.json();
    assert.equal(pair.role, "workbench");

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/phone?sessionId=${pair.sessionId}`);
    await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));

    // Send a reverse display frame from the phone
    ws.send(JSON.stringify({
      v: 1,
      ts: Date.now(),
      channel: "telemetry",
      type: "REVERSE_FRAME",
      payload: { dataUrl: "data:image/png;base64,iVBORw0KGgo=" },
    }));

    // Trigger an MCP approval gate and approve it from the phone WebSocket
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.type === "MCP_GATE_REQUEST") {
        ws.send(JSON.stringify({
          v: 1,
          ts: Date.now(),
          channel: "seneschal",
          type: "MCP_APPROVE",
          payload: { gateId: msg.payload.gateId, approved: true },
        }));
      }
    });

    const gateRes = await fetch(`http://127.0.0.1:${port}/api/phone/mcp-gate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tool: "guest_fork_card", cardId: "linux", summary: "Fork linux" }),
    });
    const gate = await gateRes.json();
    assert.equal(gate.approved, true);
    assert.equal(gate.reason, "phone-decision");

    const framesRes = await fetch(`http://127.0.0.1:${port}/api/phone/reverse-frames`);
    const frames = await framesRes.json();
    assert.equal(frames.frames[pair.sessionId].role, "workbench");
    assert.match(frames.frames[pair.sessionId].dataUrl, /^data:image\/png/);

    ws.close();
    await new Promise((resolve) => ws.addEventListener("close", resolve, { once: true }));
  } finally {
    server.closeAllConnections?.();
    if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
    if (prevData === undefined) delete process.env.POSTCARD_VM_DATA;
    else process.env.POSTCARD_VM_DATA = prevData;
    await rm(tempDir, { recursive: true, force: true });
  }
});
