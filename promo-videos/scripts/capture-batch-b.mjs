#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const CHROME_BIN =
  "/Users/joye/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const DEBUG_PORT = 9302;
const USER_DATA_DIR = "/tmp/chrome-cap-b";
const BASE_URL = "http://localhost:5173";
const OUT_DIR = "/Users/joye/Documents/code/neon-ui/promo-videos/footage";

const WIDTH = 1440;
const HEIGHT = 900;
const FPS = 30;
const FRAME_MS = 1000 / FPS;
const INTRO_MS = 400;

const DEMOS = [
  { id: "47-viral-drum-wheel", durationSec: 6.5 },
  { id: "49-agent-surgical-undo", durationSec: 7.0 },
  { id: "50-agent-xray-vault", durationSec: 6.5 },
  { id: "51-agent-firewall", durationSec: 7.0 },
  { id: "52-agent-live-aura", durationSec: 6.5 },
  { id: "55-agent-grid-matrix", durationSec: 6.5 },
  { id: "23-di-gooey", durationSec: 5.5 },
  { id: "15-island-live", durationSec: 5.5 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", (err) => reject(err), { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        } else {
          resolve(msg.result);
        }
      } else if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) {
          for (const fn of [...set]) fn(msg.params);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      let set = this.listeners.get(method);
      if (!set) {
        set = new Set();
        this.listeners.set(method, set);
      }
      const timer = setTimeout(() => {
        set.delete(handler);
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        set.delete(handler);
        resolve(params);
      };
      set.add(handler);
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function waitForPageTarget(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page;
      }
    } catch {}
    await sleep(150);
  }
  throw new Error(`Chrome DevTools on port ${port} did not become ready`);
}

function startFfmpeg(outPath) {
  const proc = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-vcodec",
      "mjpeg",
      "-framerate",
      String(FPS),
      "-i",
      "pipe:0",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "15",
      "-preset",
      "fast",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { stdio: ["pipe", "ignore", "pipe"] }
  );

  let stderr = "";
  proc.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  const done = new Promise((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.trim()}`));
    });
  });

  return { proc, done };
}

async function waitForPlayDemoButton(cdp, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const btn = btns.find(b => {
          const rect = b.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          const label = ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).trim();
          return /play demo/i.test(label);
        });
        if (!btn) return null;
        return { text: (btn.textContent || '').trim(), aria: btn.getAttribute('aria-label') || '' };
      })()`,
      returnByValue: true,
    });
    if (res?.result?.value) return res.result.value;
    await sleep(100);
  }
  return null;
}

async function clickPlayDemo(cdp) {
  const res = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const btn = btns.find(b => {
        const rect = b.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const label = ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).trim();
        return /play demo/i.test(label);
      });
      if (!btn) return { ok: false };
      btn.click();
      return { ok: true, text: (btn.textContent || '').trim() };
    })()`,
    returnByValue: true,
  });
  return res?.result?.value ?? { ok: false };
}

async function captureDemo(cdp, demo) {
  const outPath = path.join(OUT_DIR, `${demo.id}.mp4`);
  const url = `${BASE_URL}/#${demo.id}`;
  console.log(`\n=== Capturing ${demo.id} (${demo.durationSec}s) -> ${outPath} ===`);

  // Reset page to about:blank so zero timers bleed across demos
  await cdp.send("Page.navigate", { url: "about:blank" });
  await sleep(250);

  // Navigate to demo
  const loadPromise = cdp.once("Page.loadEventFired", 10000).catch(() => null);
  await cdp.send("Page.navigate", { url });
  await loadPromise;
  await sleep(900);

  const btnInfo = await waitForPlayDemoButton(cdp, 5000);
  if (!btnInfo) {
    throw new Error(`Play Demo button not found for ${demo.id}`);
  }
  console.log(`  Found Play Demo button:`, btnInfo);
  await sleep(200);

  const totalFrames = Math.round(demo.durationSec * FPS);
  const { proc: ffmpeg, done: ffmpegDone } = startFfmpeg(outPath);

  let framesWritten = 0;
  let uniqueCaptures = 0;
  let clicked = false;
  let lastBuf = null;

  async function writeFrame(buf) {
    if (!ffmpeg.stdin.write(buf)) {
      await new Promise((resolve) => ffmpeg.stdin.once("drain", resolve));
    }
    framesWritten++;
  }

  const startMs = performance.now();

  while (framesWritten < totalFrames) {
    const nextSlotMs = framesWritten * FRAME_MS;
    let elapsedMs = performance.now() - startMs;
    if (elapsedMs < nextSlotMs) {
      await sleep(nextSlotMs - elapsedMs);
      elapsedMs = performance.now() - startMs;
    }

    if (!clicked && elapsedMs >= INTRO_MS) {
      clicked = true;
      const clickRes = await clickPlayDemo(cdp);
      if (!clickRes.ok) {
        throw new Error(`Failed to click Play Demo on ${demo.id}`);
      }
      console.log(`  Clicked Play Demo at ${Math.round(elapsedMs)}ms (${clickRes.text})`);
    }

    const shot = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 92,
    });
    const buf = Buffer.from(shot.data, "base64");
    uniqueCaptures++;

    const afterCaptureMs = performance.now() - startMs;
    const targetFrameIndex = Math.min(totalFrames - 1, Math.floor(afterCaptureMs / FRAME_MS));

    while (framesWritten < targetFrameIndex && framesWritten < totalFrames - 1) {
      await writeFrame(lastBuf || buf);
    }
    if (framesWritten < totalFrames) {
      await writeFrame(buf);
    }
    lastBuf = buf;
  }

  const totalWallMs = performance.now() - startMs;
  ffmpeg.stdin.end();
  await ffmpegDone;

  const sizeBytes = statSync(outPath).size;
  console.log(
    `  Done ${demo.id}: ${framesWritten} frames (${uniqueCaptures} unique, ${(
      uniqueCaptures /
      (totalWallMs / 1000)
    ).toFixed(1)} cap fps), wall ${(totalWallMs / 1000).toFixed(2)}s, ${(sizeBytes / 1024).toFixed(1)} KB`
  );
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  rmSync(USER_DATA_DIR, { recursive: true, force: true });

  const chrome = spawn(
    CHROME_BIN,
    [
      "--headless=new",
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      "--force-device-scale-factor=1",
      "--hide-scrollbars",
      "--disable-gpu-vsync",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${USER_DATA_DIR}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );

  let chromeStderr = "";
  chrome.stderr.on("data", (d) => {
    chromeStderr += d.toString();
  });

  const cleanup = () => {
    if (chrome.pid && !chrome.killed) {
      try {
        process.kill(chrome.pid, "SIGTERM");
      } catch {}
    }
  };
  process.on("SIGINT", () => {
    cleanup();
    process.exit(130);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(143);
  });

  let cdp = null;
  try {
    console.log(`Launched Chrome PID ${chrome.pid} on debug port ${DEBUG_PORT}`);
    const target = await waitForPageTarget(DEBUG_PORT);
    cdp = new CDPClient(target.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    for (const demo of DEMOS) {
      await captureDemo(cdp, demo);
    }

    await cdp.send("Page.navigate", { url: "about:blank" });
    console.log("\nAll 8 batch-b demos captured successfully!");
  } catch (err) {
    console.error("Capture error:", err);
    if (chromeStderr) {
      console.error("Chrome stderr tail:", chromeStderr.slice(-1000));
    }
    process.exitCode = 1;
  } finally {
    cdp?.close();
    if (chrome.pid) {
      try {
        process.kill(chrome.pid, "SIGTERM");
      } catch {}
      await sleep(500);
      try {
        process.kill(chrome.pid, "SIGKILL");
      } catch {}
    }
    rmSync(USER_DATA_DIR, { recursive: true, force: true });
    console.log(`Cleaned up Chrome PID ${chrome.pid} and ${USER_DATA_DIR}`);
  }
}

main();
