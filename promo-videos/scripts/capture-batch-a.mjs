import { spawn } from "node:child_process"
import { mkdirSync, rmSync, statSync } from "node:fs"
import path from "node:path"
import { performance } from "node:perf_hooks"

const CHROME_BIN =
  "/Users/joye/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const DEBUG_PORT = 9301
const USER_DATA_DIR = "/tmp/chrome-cap-a"
const BASE_URL = "http://localhost:5173"
const OUT_DIR = "/Users/joye/Documents/code/neon-ui/promo-videos/footage"

const WIDTH = 1440
const HEIGHT = 900
const FPS = 30
const FRAME_MS = 1000 / FPS
const INTRO_FRAMES = 12 // 0.4s
const TOTAL_FRAMES = 195 // 6.5s

const DEMOS = [
  "48-agent-speed-race",
  "38-viral-metal-card",
  "39-viral-coverflow",
  "40-viral-radial-pie",
  "42-viral-command-lens",
  "45-viral-snap-drawer",
  "46-viral-magnetic-dock",
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class CDPClient {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.eventListeners = new Map()

    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id)
        if (entry) {
          this.pending.delete(msg.id)
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`))
          } else {
            entry.resolve(msg.result)
          }
        }
      } else if (msg.method) {
        const listeners = this.eventListeners.get(msg.method)
        if (listeners) {
          for (const fn of [...listeners]) {
            fn(msg.params)
          }
        }
      }
    })

    ws.addEventListener("close", () => {
      for (const [, entry] of this.pending) {
        entry.reject(new Error("CDP WebSocket closed"))
      }
      this.pending.clear()
    })
  }

  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  once(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      let listeners = this.eventListeners.get(method)
      if (!listeners) {
        listeners = new Set()
        this.eventListeners.set(method, listeners)
      }
      const timer = setTimeout(() => {
        listeners.delete(handler)
        reject(new Error(`Timed out waiting for CDP event ${method}`))
      }, timeoutMs)
      const handler = (params) => {
        clearTimeout(timer)
        listeners.delete(handler)
        resolve(params)
      }
      listeners.add(handler)
    })
  }

  close() {
    this.ws.close()
  }
}

async function waitForDebuggerTarget(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      if (res.ok) {
        const targets = await res.json()
        const page = targets.find(
          (t) => t.type === "page" && t.webSocketDebuggerUrl
        )
        if (page) return page
      }
    } catch {
      // Chrome still starting
    }
    await sleep(150)
  }
  throw new Error(`Timed out waiting for Chrome DevTools on port ${port}`)
}

async function connectCDP(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true })
    ws.addEventListener("error", (err) => reject(err), { once: true })
  })
  return new CDPClient(ws)
}

function writeFrame(stream, buffer) {
  return new Promise((resolve, reject) => {
    const onError = (err) => reject(err)
    stream.once("error", onError)
    const ok = stream.write(buffer, () => {
      stream.removeListener("error", onError)
    })
    if (ok) {
      stream.removeListener("error", onError)
      resolve()
    } else {
      stream.once("drain", () => {
        stream.removeListener("error", onError)
        resolve()
      })
    }
  })
}

async function evaluateJson(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (res.exceptionDetails) {
    throw new Error(
      `Runtime.evaluate error: ${res.exceptionDetails.text ?? JSON.stringify(res.exceptionDetails)}`
    )
  }
  return res.result?.value
}

async function findPlayButton(cdp) {
  return evaluateJson(
    cdp,
    `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const match = buttons.find((b) => {
        const txt = (b.textContent || '').trim();
        const rect = b.getBoundingClientRect();
        return /play demo|start race/i.test(txt) && rect.width > 0 && rect.height > 0 && !b.disabled;
      });
      return match ? (match.textContent || '').trim() : null;
    })()`
  )
}

async function clickPlayButton(cdp) {
  return evaluateJson(
    cdp,
    `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const match = buttons.find((b) => {
        const txt = (b.textContent || '').trim();
        const rect = b.getBoundingClientRect();
        return /play demo|start race/i.test(txt) && rect.width > 0 && rect.height > 0 && !b.disabled;
      });
      if (!match) return null;
      match.click();
      return (match.textContent || '').trim();
    })()`
  )
}

async function clickStopButton(cdp) {
  return evaluateJson(
    cdp,
    `(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const match = buttons.find((b) => {
        const txt = (b.textContent || '').trim();
        const rect = b.getBoundingClientRect();
        return /^stop$/i.test(txt) && rect.width > 0 && rect.height > 0 && !b.disabled;
      });
      if (!match) return false;
      match.click();
      return true;
    })()`
  )
}

async function recordDemo(cdp, demoId) {
  const outPath = path.join(OUT_DIR, `${demoId}.mp4`)
  console.log(`\n=== Recording ${demoId} -> ${outPath} ===`)

  // Reset cleanly via about:blank first so React mounts fresh for this hash
  await cdp.send("Page.navigate", { url: "about:blank" })
  await sleep(150)

  const loadPromise = cdp.once("Page.loadEventFired", 15000).catch(() => null)
  await cdp.send("Page.navigate", { url: `${BASE_URL}/#${demoId}` })
  await loadPromise
  await sleep(900)

  // Wait for Play Demo / Start Race button
  let btnLabel = null
  const btnDeadline = Date.now() + 5000
  while (Date.now() < btnDeadline) {
    btnLabel = await findPlayButton(cdp)
    if (btnLabel) break
    await sleep(100)
  }
  if (!btnLabel) {
    throw new Error(`Could not find Play Demo / Start Race button on ${demoId}`)
  }
  console.log(`  Found button: "${btnLabel}"`)
  await sleep(200)

  const ffmpeg = spawn(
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
      "-vf",
      "format=yuv420p",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-color_range",
      "tv",
      "-crf",
      "15",
      "-preset",
      "fast",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { stdio: ["pipe", "inherit", "inherit"] }
  )

  const ffmpegExit = new Promise((resolve, reject) => {
    ffmpeg.once("error", reject)
    ffmpeg.once("close", (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited with code ${code} for ${demoId}`))
    })
  })

  const startMs = performance.now()
  let framesWritten = 0
  let capturedCount = 0
  let clicked = false
  let lastBuf = null

  while (framesWritten < TOTAL_FRAMES) {
    const nextFrameTime = framesWritten * FRAME_MS
    const now = performance.now() - startMs
    if (now < nextFrameTime) {
      await sleep(nextFrameTime - now)
    }

    if (!clicked && framesWritten >= INTRO_FRAMES) {
      clicked = true
      const clickedLabel = await clickPlayButton(cdp)
      console.log(
        `  Clicked "${clickedLabel}" at t=${((performance.now() - startMs) / 1000).toFixed(2)}s (frame ${framesWritten})`
      )
    }

    const shot = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 92,
    })
    const buf = Buffer.from(shot.data, "base64")
    capturedCount++

    const elapsedMs = performance.now() - startMs
    const targetFrameIndex = Math.min(
      TOTAL_FRAMES,
      Math.max(framesWritten + 1, Math.floor(elapsedMs / FRAME_MS) + 1)
    )
    const slots = targetFrameIndex - framesWritten

    for (let i = 0; i < slots; i++) {
      const frameBuf = i < slots - 1 && lastBuf ? lastBuf : buf
      await writeFrame(ffmpeg.stdin, frameBuf)
    }
    lastBuf = buf
    framesWritten = targetFrameIndex
  }

  const totalSec = (performance.now() - startMs) / 1000
  ffmpeg.stdin.end()
  await ffmpegExit

  const sizeBytes = statSync(outPath).size
  console.log(
    `  Done ${demoId}: ${framesWritten} frames (${capturedCount} unique shots) in ${totalSec.toFixed(2)}s -> ${(sizeBytes / 1024).toFixed(1)} KB`
  )

  await clickStopButton(cdp).catch(() => {})
  await cdp.send("Page.navigate", { url: "about:blank" }).catch(() => {})
  await sleep(150)
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  rmSync(USER_DATA_DIR, { recursive: true, force: true })

  console.log("Launching Chrome for Testing...")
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
  )

  let cdp = null
  try {
    const target = await waitForDebuggerTarget(DEBUG_PORT)
    cdp = await connectCDP(target.webSocketDebuggerUrl)
    await cdp.send("Page.enable")
    await cdp.send("Runtime.enable")
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    })

    for (const demoId of DEMOS) {
      await recordDemo(cdp, demoId)
    }

    console.log("\nAll 7 demos recorded successfully!")
  } finally {
    if (cdp) {
      try {
        cdp.close()
      } catch {}
    }
    if (chrome && chrome.pid && !chrome.killed) {
      chrome.kill("SIGTERM")
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try {
            chrome.kill("SIGKILL")
          } catch {}
          resolve()
        }, 3000)
        chrome.once("exit", () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    rmSync(USER_DATA_DIR, { recursive: true, force: true })
    console.log("Cleaned up Chrome process and /tmp/chrome-cap-a.")
  }
}

main().catch((err) => {
  console.error("FATAL:", err)
  process.exit(1)
})
