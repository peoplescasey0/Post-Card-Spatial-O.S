export type SmartClipboardMatch =
  | { kind: "otp"; value: string; label: string }
  | { kind: "ssh-key"; value: string; label: string }
  | { kind: "url"; value: string; label: string }
  | { kind: "text"; value: string; label: string };

export function parseSmartClipboardText(raw: string): SmartClipboardMatch | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const otpMatch = /\b(\d{6,8})\b/.exec(trimmed);
  if (otpMatch && trimmed.length <= 48) {
    return { kind: "otp", value: otpMatch[1], label: `OTP ${otpMatch[1]}` };
  }
  if (/^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-\S+)\s+\S+/.test(trimmed)) {
    return { kind: "ssh-key", value: trimmed, label: "SSH Public Key" };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { kind: "url", value: trimmed, label: "URL" };
  }
  return { kind: "text", value: trimmed.slice(0, 160), label: "Text Snippet" };
}

export function computeHapticDetent(accumulatedDeltaPx: number, stepPx = 48): { snapped: boolean; remainder: number } {
  if (Math.abs(accumulatedDeltaPx) >= stepPx) {
    return {
      snapped: true,
      remainder: accumulatedDeltaPx % stepPx,
    };
  }
  return { snapped: false, remainder: accumulatedDeltaPx };
}

export function initPocketNodeOverlay(options: {
  getSelectedCardId: () => string;
  sendPhoneEnvelope: (envelope: { channel: string; type: string; cardId?: string; payload?: Record<string, unknown> }) => void;
  onLocalLockdownToggle: () => void;
  onStatusToast: (msg: string) => void;
}): void {
  if (typeof document === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const isPocketMode = params.has("phoneSession") || params.get("pocket") === "1";
  const deck = document.getElementById("pocket-deck");
  if (!deck) return;
  deck.hidden = !isPocketMode;
  if (!isPocketMode) return;

  const trackpad = document.getElementById("pocket-trackpad");
  const stylusStatus = document.getElementById("pocket-stylus-status");
  const fileInput = document.getElementById("pocket-drop-file") as HTMLInputElement | null;
  const dropBtn = document.getElementById("pocket-drop-send");
  const clipInput = document.getElementById("pocket-clip-input") as HTMLInputElement | null;
  const clipInjectBtn = document.getElementById("pocket-clip-inject");
  const lockdownBtn = document.getElementById("pocket-lockdown-btn");

  let lastX = 0;
  let dragging = false;
  let detentAccum = 0;

  trackpad?.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    trackpad.setPointerCapture?.(e.pointerId);
    if (e.pointerType === "pen" && stylusStatus) {
      stylusStatus.textContent = `Stylus: pressure ${e.pressure.toFixed(2)} · tilt (${e.tiltX}, ${e.tiltY})`;
    }
  });

  trackpad?.addEventListener("pointermove", (e) => {
    if (e.pointerType === "pen" && stylusStatus) {
      stylusStatus.textContent = `Stylus: pressure ${e.pressure.toFixed(2)} · tilt (${e.tiltX}, ${e.tiltY})`;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    if (Math.abs(dx) < 0.5) return;
    options.sendPhoneEnvelope({
      channel: "spatial",
      type: "TURNTABLE_IMPULSE",
      cardId: options.getSelectedCardId(),
      payload: { vx: dx * 1.4 },
    });
    const detent = computeHapticDetent(detentAccum + dx);
    detentAccum = detent.remainder;
    if (detent.snapped && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([12]);
    }
  });

  const endDrag = () => {
    dragging = false;
    detentAccum = 0;
  };
  trackpad?.addEventListener("pointerup", endDrag);
  trackpad?.addEventListener("pointercancel", endDrag);

  lockdownBtn?.addEventListener("click", () => {
    options.onLocalLockdownToggle();
  });

  dropBtn?.addEventListener("click", () => {
    const file = fileInput?.files?.[0];
    if (!file) {
      options.onStatusToast("Choose a file first to fling to the selected card.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      const cardId = options.getSelectedCardId();
      void fetch("/api/guest/file-drop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fromCardId: "pocket-node",
          toCardId: cardId,
          os: "linux",
          fileName: file.name,
          contentBase64: base64,
        }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          options.sendPhoneEnvelope({
            channel: "drop",
            type: "FLING_DROP",
            cardId,
            payload: { fileName: file.name, bytes: file.size },
          });
          options.onStatusToast(`Flung ${file.name} → ${cardId}`);
        })
        .catch((err) => options.onStatusToast(err instanceof Error ? err.message : "File drop failed."));
    };
    reader.readAsDataURL(file);
  });

  clipInjectBtn?.addEventListener("click", () => {
    const parsed = parseSmartClipboardText(clipInput?.value ?? "");
    if (!parsed) {
      options.onStatusToast("Paste an OTP, SSH key, or snippet first.");
      return;
    }
    const cardId = options.getSelectedCardId();
    if (parsed.kind === "ssh-key") {
      void fetch("/api/guest/ssh-key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cardId, publicKey: parsed.value }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          options.onStatusToast(`Provisioned ${parsed.label} → ${cardId}`);
        })
        .catch((err) => options.onStatusToast(err instanceof Error ? err.message : "SSH key inject failed."));
      return;
    }
    void fetch("/api/guest/paper-plane", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fromCardId: "pocket-node",
        toCardId: cardId,
        os: "linux",
        message: parsed.value,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        options.onStatusToast(`Injected ${parsed.label} → ${cardId}`);
      })
      .catch((err) => options.onStatusToast(err instanceof Error ? err.message : "Clipboard inject failed."));
  });

  const syncFoldableLayout = () => {
    const vv = window.visualViewport;
    const isFoldedHalf = Boolean(vv && vv.height < 460 && window.innerHeight > vv.height + 120);
    deck.classList.toggle("pocket-folded", isFoldedHalf);
  };
  window.visualViewport?.addEventListener("resize", syncFoldableLayout);
  syncFoldableLayout();
}
