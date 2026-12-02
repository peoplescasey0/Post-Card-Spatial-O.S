import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 5173);

const lanIps = [];
for (const entries of Object.values(os.networkInterfaces())) {
  for (const entry of entries ?? []) {
    if (entry.family === "IPv4" && !entry.internal) {
      lanIps.push(entry.address);
    }
  }
}

const hostname = os.hostname();
const mdnsHost = hostname.endsWith(".local") ? hostname : `${hostname}.local`;
const allowedHosts = [...new Set([...lanIps, hostname, mdnsHost].filter(Boolean))];
const primaryIp = lanIps[0] ?? hostname;

console.log("");
console.log("Post Card LAN mode enabled (private RFC1918 & link-local clients only)");
console.log(`Phone / LAN URL: http://${primaryIp}:${port}`);
if (lanIps.length > 1) {
  console.log(`Other LAN IPs:   ${lanIps.slice(1).map((ip) => `http://${ip}:${port}`).join(", ")}`);
}
console.log("");

const viteBin = path.join(workspaceDir, "node_modules", "vite", "bin", "vite.js");
const child = spawn(process.execPath, [viteBin, "--host", "0.0.0.0", "--port", String(port)], {
  cwd: workspaceDir,
  stdio: "inherit",
  env: {
    ...process.env,
    POSTCARD_LAN_ACCESS: "1",
    __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: allowedHosts.join(","),
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
