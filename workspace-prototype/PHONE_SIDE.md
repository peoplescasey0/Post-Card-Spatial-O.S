# Post Card OS — Phone / LAN Client Branch (`phone/lan-client`)

This branch is the **Phone / Mobile LAN Client** track of the project.

## Team Split
- **Phone Team (`phone/lan-client`):**
  - Mobile-first / touch UI, responsive Deck (`#instrument-dialog`), swipe/flick gestures, QR code pairing, Pocket Drop (phone-to-VM `/api/guest/file-drop`), and same-origin `/api/guest/display/<cardId>` noVNC viewing over Wi-Fi (`npm run dev:lan`).
  - Primary files: `dev-lan.mjs`, `src/main.ts` (`resolveGuestDisplayUrl`, touch/mobile UI), `src/style.css` (mobile breakpoints), `index.html`, `tests/lan-mode.test.mjs`.
- **PC / Host Team (`theming-wip`):**
  - Local QEMU/KVM/WSL2 hypervisor lifecycle, snapshots, Action Journal, Seneschal/Ollama planner, MCP server (`guest-mcp.mjs`), Lockdown/security boundaries, and 3D Studio desktop rendering.
  - Primary files: `guest-api.mjs`, `guest-mcp.mjs`, `src/butler.ts`, `src/room-environments.ts`.

## Running LAN Mode for Phone Testing
```bash
npm run dev:lan
```
Open the printed `http://<lan-ip>:5173` URL on a phone on the same Wi-Fi.
