# PHONE_SIDE.md — Post Card Spatial OS: Pocket Node & LAN Client Architecture

**Target Branch:** `phone/lan-client` (branched from `theming-wip` @ `4b734b8`)  
**Host Counterpart:** `theming-wip` (PC Spatial Hypervisor, Seneschal/Ollama, MCP, Lockdown, Action Journal, Flat Deck, 3D Room Environment)  
**Design Philosophy:** Zero cloud dependencies. Zero subscription bloat. The phone is not a shrunken desktop monitor—it is a **Tactile Spatial Controller, Hardware Sensor Node, Cryptographic Key, and Pocket Vault** operating over local LAN (`dev-lan.mjs`) and hardware umbilical bridges.

---

## 1. Core LAN Infrastructure & Routing Contract (Baseline)

### 1.1 `dev-lan.mjs` & Local Network Discovery
* **Dual-Bind Server:** Vite/Node dev and production server binds to `0.0.0.0` with mDNS/Bonjour broadcast (`postcard-host.local`) alongside direct IPv4/link-local (`10.0.0.x` / Tailscale subnet) resolution.
* **PWA Manifest & Service Worker:** Full-screen standalone installable Progressive Web App (`display: "standalone"`, `orientation: "any"`), caching UI shells offline and auto-reconnecting to the last paired host socket within `<250ms` of Wi-Fi lock.
* **Adaptive Bandwidth ("Potato LAN" Mode):** Dynamic telemetry probe measuring RTT and packet loss over WebSocket. Automatically degrades gracefully across 4 tiers:
  1. **Tier 0 (Ultra / Wired-Bridge):** 60 FPS ARGB/WebP guest frame deltas + raw IMU stream + uncompressed audio.
  2. **Tier 1 (Standard 5GHz LAN):** 30 FPS adaptive quality + delta dirty-rect updates.
  3. **Tier 2 (Congested Wi-Fi):** 10 FPS grayscale/edge-contrast frames + priority input channel.
  4. **Tier 3 (Survival Mode):** Framebuffer paused; pure JSON telemetry, Action Journal ticker, Seneschal voice/text, and Lockdown controls.

### 1.2 Guest Display Proxy & URL Resolution
* **`resolveGuestDisplayUrl(cardId, mode)`:** Client-side resolver routing guest framebuffer streams through the host proxy (`/api/guest/display/<cardId>`) rather than exposing raw VNC/SPICE/QEMU ports to the LAN.
* **Stream Modes:**
  * `?mode=full` — Interactive guest framebuffer for active touch/stylus control.
  * `?mode=thumb` — Low-res (`240x135`) live preview tiles for the 3D carousel HUD and Fling-to-Card targets.
  * `?mode=ocr` — Single high-res frame capture routed directly to host vision pipeline.

---

## 2. Tactile & Spatial Navigation Flips (Phone as 3D Hardware Controller)

### 2.1 3D Turntable Trackpad & Inertia Physics
* **Gesture Surface:** Dedicated touch-pad mode translating horizontal swipe velocity into angular momentum (`turntable.applyImpulse(vx)`) on the PC’s Three.js spatial card carousel.
* **Z-Axis Depth Pinch:** Two-finger pinch/spread pushes or pulls the focused VM card along the Z-axis (`camera.focusDepth`) in the 3D Room Environment.
* **Haptic Detents:** Triggers `navigator.vibrate([12])` micro-pulses when:
  * A rotating 3D card snaps into the center focal slot.
  * A guest VM finishes booting or passes a health check.
  * A Lockdown state transition or MCP gate triggers.

### 2.2 Gyroscope / IMU "Magic Window" & Parallax Head-Tracking
* **9-DoF Sensor Pipe:** Streams `DeviceOrientation` (`alpha`, `beta`, `gamma`) and `DeviceMotion` over WebSocket at 60Hz (`ws.send(imuPacket)`).
* **Mode A — Desktop Parallax:** Subtle wrist tilt shifts the PC’s 3D Room camera perspective, creating glasses-free depth perception.
* **Mode B — AR Portal Window:** Holding the phone upright turns the screen into a literal window into the 3D Room; physically turning around pans the camera across all 24 spatial card slots.

### 2.3 Device-Specific Form Factor Adaptations
* **Foldable Deck Mode (Moto Razr Half-Fold):** Listens to `window.visualViewport` hinge geometry/aspect-ratio shifts. When folded ~90°:
  * *Top Viewport:* Renders live `/api/guest/display/<cardId>` or Action Journal telemetry.
  * *Bottom Viewport:* Morphs into a backlit tactile macro deck, radial turntable wheel, or terminal modifier keypad (`CTRL`, `ALT`, `SUPER`, `ESC`, `TTY1-6`).
* **Active Stylus Precision Canvas (Moto G Stylus):** Captures `PointerEvent` (`pressure`, `tiltX`, `tiltY`, `pointerType === 'pen'`) and maps coordinates directly onto the active guest VM or Freeplane `.mm` mind-map canvas for pressure-sensitive diagramming and annotation.

---

## 3. Pocket Drop & Zero-Copy LAN Bridge Evolution

### 3.1 Directional "Fling-to-Card" Targeting
* **Radial Target Arc:** Dragging any local file (`.iso`, `.img`, `.apk`, `.rs`, `.mm`, screenshots) spawns an arc of active guest cards along the top bezel.
* **Direct Guest Injection:** Flinging upward toward `cardId` streams the binary payload straight into that specific guest’s shared VirtFS/9p mount or `/tmp/pocket-drop/` directory—bypassing the host desktop entirely.

### 3.2 Bidirectional Live Clipboard & OTP Interceptor
* **Instant Sync:** Sub-50ms clipboard mirror over authenticated WebSocket.
* **Smart Parsing:** Automatically detects 6–8 digit 2FA/OTP codes, SSH keys, or URLs copied on the phone and offers a one-tap "Inject & Enter" macro into the currently focused guest VM terminal.

### 3.3 Hardware I/O Throw (Camera, Mic, Audio, Block Storage)
* **Virtual Webcam & Workbench OCR:** Streams the phone’s rear camera (`getUserMedia`) to a virtual V4L2/DirectShow device inside a guest VM, or captures high-contrast macro photos of circuit boards/serial tags and pipes extracted OCR text into Seneschal or a Freeplane node.
* **Audio Sink & Mic Throw:** Routes WebAudio PCM streams from a specific `cardId` to phone Bluetooth/speakers so builds, renders, or media can be monitored away from the desk.
* **Phone-as-USB-Key (Network Block Device):** Exposes local `.iso` or `.img` files on phone storage via HTTP byte-range endpoints so QEMU on the PC can hot-mount phone files as virtual read-only USB/CD-ROM drives.

---

## 4. Seneschal / Ollama & MCP Pocket Intelligence

### 4.1 Push-to-Talk "Walkie-Talkie" Orchestrator
* **Hold-to-Speak:** Thumb-anchored PTT button streams raw Opus/PCM audio over LAN WebSocket to host Whisper/Ollama.
* **Intent Execution:** Translates spoken commands (*"Seneschal, snapshot Fedora on card 2, spin up Kali on card 5, and lock down external bridges"*) directly into MCP tool invocations on `theming-wip`.

### 4.2 Contextual "What Am I Looking At?" Vision Query
* **One-Tap Frame Grab:** Captures the active `/api/guest/display/<cardId>` buffer on the host, passes it to local vision inference (Gemma 3 / LLaVA via Ollama), and returns stack-trace root causes or UI summaries straight to the phone screen without cluttering the 3D workspace.

### 4.3 Tactile MCP Approval Gates
* **Human-in-the-Loop Firewall:** Any destructive or privileged MCP tool call (filesystem deletion, kernel module reload, network interface bridge change, VM teardown) pauses execution and pushes an interactive cryptographic approval card to the phone.

### 4.4 Pocket Mind-Map Node Injector
* Rapid-fire voice or text notes typed on the phone are automatically structured, tagged by Seneschal, and appended as live child nodes into the active Freeplane `.mm` topology on the PC.

---

## 5. Lockdown, Security & Action Journal Hardware Key

### 5.1 Cryptographic QR Pairing & Scoped Session Tokens
* **Ephemeral Handshake:** Host generates a rotating QR code containing `hostIp`, `wsPort`, `ephemeralPubKey`, and a `scope` token:
  * `SCOPE_ADMIN`: Full turntable, VM power, MCP approval, Lockdown override, Pocket Drop.
  * `SCOPE_VIEWER`: Read-only `/api/guest/display/<cardId>` + Action Journal observer.
  * `SCOPE_DROP_ONLY`: Sandboxed file drop to `/incoming` only (safe for untrusted devices).

### 5.2 Proximity Auto-Lockdown (Dead-Man’s Switch)
* **Heartbeat & RSSI Monitor:** Host monitors phone WebSocket heartbeat + optional Bluetooth/Wi-Fi signal threshold.
* **Walk-Away Trigger:** If the phone disconnects or drops below proximity threshold for `>N` seconds, the host automatically engages **Lockdown**:
  * Blanks/blurs all 3D spatial cards on the PC monitor.
  * Locks host keyboard/mouse input.
  * Pauses or snapshots sensitive VMs and logs `AUTO_LOCKDOWN_PROXIMITY` to the Action Journal.
* **Walk-Back Unlock:** Re-entering LAN range with an authenticated phone session prompts a single biometric tap to restore the exact spatial workspace state.

### 5.3 Live Action Journal "Black Box" & Time-Travel Rollback
* **Real-Time Telemetry Ticker:** Streams every hypervisor event, MCP call, VM state change, and Lockdown trigger to the phone.
* **Tap-to-Rewind:** Tapping any historical journal entry on the phone displays the state diff and offers a one-tap rollback to that exact snapshot.

### 5.4 Shielded Panic / Freeze Kill Switch
* A two-stage slide-to-arm hardware macro on the phone that immediately issues `SIGSTOP` to all QEMU child processes, severs virtual TAP/bridge network interfaces, and zeroes volatile clipboard/drop buffers.

---

## 6. Pushing the Line: Experimental & Boundary-Breaking Architectures

*Everything below pushes past standard web-client patterns into bare-metal, multi-node, and physical-hardware integration.*

### 6.1 Reverse Display Flip (Phone Inside the 3D Room)
* **Bidirectional Spatial Card:** Flips `/api/guest/display/<cardId>` in reverse. Using WebRTC screen capture or Android ADB/scrcpy over LAN, the phone’s live screen (or a Motorola Smart Connect / Termux session) renders as an interactive 3D spatial card *inside* the PC’s 3D Room Environment alongside Fedora, Windows, and bare-metal Rust guests.

### 6.2 Multi-Phone "War Room" Swarm Topology
* **Simultaneous Multi-Client Roles:** Supports multiple paired mobile devices bound to distinct spatial roles simultaneously:
  * *Node A (Primary Phone):* 3D Turntable controller, Seneschal PTT, and Proximity Key.
  * *Node B (Secondary Phone / Tablet):* Dedicated live `cardId` monitor or system telemetry HUD (CPU/RAM/CXL pool/QEMU metrics).
  * *Node C (Workbench Device):* Dedicated camera/OCR scanner and hardware serial monitor.

### 6.3 Bare-Metal Kernel Umbilical Relay (COM1 `0x3F8` & ESP32 Bridge)
* **Direct Micro-Kernel Telemetry:** Bridges the host PC’s serial port (`0x3F8` / QEMU serial socket) and ESP32 workshop nodes straight to the phone UI.
* **Pocket Kernel Panic Console:** Even if the host desktop compositor freezes or a bare-metal `postcard-minimal-kernel` guest triple-faults, raw serial registers, stack dumps, and memory maps continue streaming live to the phone screen—allowing hard QEMU resets or kernel binary hot-swaps from the phone.

### 6.4 Wi-Fi CSI Presence Radar Integration
* **Spatial Awareness Loop:** Correlates ESP32/router Wi-Fi Channel State Information (CSI) movement vectors with the phone’s IMU and LAN heartbeat to distinguish between *"user walked across the room"* vs. *"unauthorized presence at the desk while phone is away,"* escalating Lockdown automatically.

### 6.5 Peer-to-Peer WebRTC DataChannels (Zero-Broker Bypass)
* After initial QR pairing via `dev-lan.mjs`, upgrades binary streams (framebuffer deltas, audio throw, Pocket Drop chunks) to direct peer-to-peer WebRTC `RTCDataChannel`s with unordered/unreliable UDP-like delivery for sub-10ms input latency.

### 6.6 Offline Crypto-Vault & Dead-Drop Sync
* Uses the phone’s IndexedDB / OPFS encrypted with WebCrypto (`AES-GCM` derived from pairing key) as an air-gapped cold-storage vault for `.mm` mind maps, SSH keys, and kernel patches—auto-syncing diffs only when physically docked on the trusted LAN.

---

## 7. Shared WebSocket Protocol Schema (`ws://<host>/ws/phone`)

All communication between `phone/lan-client` and `theming-wip` adheres to this typed envelope so both branches evolve independently without breaking contracts:

```json
{
  "v": 1,
  "ts": 1796242860000,
  "sessionId": "ephemeral-uuid",
  "scope": "SCOPE_ADMIN",
  "channel": "spatial | input | drop | seneschal | security | telemetry",
  "type": "TURNTABLE_IMPULSE | IMU_FRAME | FLING_DROP | PTT_AUDIO | MCP_APPROVE | LOCKDOWN_SET | SERIAL_RAW",
  "cardId": "card-01",
  "payload": {}
}
```
