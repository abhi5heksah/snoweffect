import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p)) || null;
}

function createStaticServer() {
  const testHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SnowEffect Browser E2E</title>
  <style>
    body { margin: 0; background: #0b1d3a; }
    .box { position: relative; width: 320px; height: 220px; background: #102a4e; }
  </style>
</head>
<body>
  <div id="box-a" class="box"></div>
  <div id="box-b" class="box"></div>
  <div id="box-zero" class="box" style="width:0px;height:0px;"></div>
  <script src="/dist/snoweffect.iife.js"></script>
  <script type="module">
    import { startSnow, stopSnow, pauseSnow } from "/dist/index.mjs";
    window.__esmSnow = { startSnow, stopSnow, pauseSnow };
  </script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    const reqPath = (req.url || "/").split("?")[0];
    if (reqPath === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(testHtml);
      return;
    }
    const filePath = path.join(ROOT, reqPath);
    if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath);
    const type =
      ext === ".mjs" || ext === ".js"
        ? "application/javascript; charset=utf-8"
        : "text/plain; charset=utf-8";
    res.writeHead(200, { "Content-Type": type });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function launchBrowser(executable) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "snow-chrome-"));
  const proc = spawn(
    executable,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsEndpoint = await new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for DevTools URL: ${buffer}`)), 10000);
    const onData = (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    };
    proc.stderr.on("data", onData);
    proc.stdout.on("data", onData);
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early with code ${code}: ${buffer}`));
    });
  });

  const port = new URL(wsEndpoint).port;
  const targetsRes = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = await targetsRes.json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const events = [];

  ws.addEventListener("message", (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });

  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  }

  return {
    send,
    evaluate,
    events,
    async close() {
      ws.close();
      proc.kill();
      await new Promise((r) => setTimeout(r, 200));
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

test("real browser E2E: ESM/IIFE, multi-instance, ResizeObserver, reduced-motion, stop/start/destroy", async () => {
  const browserBin = findBrowserExecutable();
  assert.ok(browserBin, "Expected Chrome or Edge binary for headless browser tests");

  const { server, url } = await createStaticServer();
  const cdp = await launchBrowser(browserBin);

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url });
    await new Promise((r) => setTimeout(r, 500));

    // Wait for ESM module script to finish loading
    const ready = await cdp.evaluate(`new Promise((resolve) => {
      const check = () => (window.__esmSnow && window.SnowEffect ? resolve(true) : setTimeout(check, 20));
      check();
    })`);
    assert.equal(ready, true);

    // 1) Multi-instance (ESM) + IIFE parity + pixel rendering verification
    const initStats = await cdp.evaluate(`new Promise((resolve) => {
      const a = document.getElementById("box-a");
      const b = document.getElementById("box-b");
      window.__cA = window.__esmSnow.startSnow({ target: a, count: 60, opacity: 1, minSize: 2, maxSize: 3 });
      window.__cB = window.__esmSnow.startSnow({ target: b, count: 60, opacity: 1, minSize: 2, maxSize: 3 });
      window.__cIife = window.SnowEffect.startSnow({ count: 30, opacity: 1, minSize: 2, maxSize: 3 });

      setTimeout(() => {
        const c1 = a.querySelector("canvas");
        const c2 = b.querySelector("canvas");
        const cBody = document.body.querySelector(":scope > canvas");
        const countNonZero = (canvas) => {
          const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
          return count;
        };
        resolve({
          hasCanvasA: Boolean(c1),
          hasCanvasB: Boolean(c2),
          hasCanvasIife: Boolean(cBody),
          ariaA: c1?.getAttribute("aria-hidden"),
          pixelsA: countNonZero(c1),
          pixelsB: countNonZero(c2),
          pixelsIife: countNonZero(cBody),
        });
      }, 150);
    })`);

    assert.equal(initStats.hasCanvasA, true);
    assert.equal(initStats.hasCanvasB, true);
    assert.equal(initStats.hasCanvasIife, true);
    assert.equal(initStats.ariaA, "true");
    assert.ok(initStats.pixelsA > 0, "Expected rendered snow pixels on canvas A");
    assert.ok(initStats.pixelsB > 0, "Expected rendered snow pixels on canvas B");
    assert.ok(initStats.pixelsIife > 0, "Expected rendered snow pixels on IIFE canvas");

    // 2) pauseSnow() pauses without destroying, then start() resumes
    const pauseResume = await cdp.evaluate(`new Promise((resolve) => {
      window.__esmSnow.pauseSnow();
      window.SnowEffect.pauseSnow();
      const a = document.getElementById("box-a");
      const b = document.getElementById("box-b");
      const c1 = a.querySelector("canvas");
      const c2 = b.querySelector("canvas");
      const cBody = document.body.querySelector(":scope > canvas");
      const hasAlpha = (canvas) => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
        return false;
      };
      const clearedA = !hasAlpha(c1);
      const clearedB = !hasAlpha(c2);
      const clearedIife = !hasAlpha(cBody);

      window.__cA.start();
      window.__cIife.destroy();
      setTimeout(() => {
        resolve({
          canvasesStillAttached: Boolean(a.querySelector("canvas") && b.querySelector("canvas")),
          clearedA,
          clearedB,
          clearedIife,
          resumedA: hasAlpha(c1),
          staysPausedB: !hasAlpha(c2),
          iifeDestroyed: !document.body.querySelector(":scope > canvas"),
        });
      }, 120);
    })`);

    assert.equal(pauseResume.canvasesStillAttached, true);
    assert.equal(pauseResume.clearedA, true);
    assert.equal(pauseResume.clearedB, true);
    assert.equal(pauseResume.clearedIife, true);
    assert.equal(pauseResume.resumedA, true);
    assert.equal(pauseResume.staysPausedB, true);
    assert.equal(pauseResume.iifeDestroyed, true);

    // 3) ResizeObserver on zero-sized container expanding without window resize
    const roResult = await cdp.evaluate(`new Promise((resolve) => {
      const z = document.getElementById("box-zero");
      window.__cZ = window.__esmSnow.startSnow({ target: z, count: 40, opacity: 1 });
      const canvas = z.querySelector("canvas");
      const beforeW = canvas.width;
      z.style.width = "280px";
      z.style.height = "160px";
      setTimeout(() => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        let pixels = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) pixels++;
        resolve({ beforeW, afterW: canvas.width, afterH: canvas.height, pixels });
      }, 180);
    })`);

    assert.equal(roResult.beforeW, 0);
    assert.ok(roResult.afterW >= 280);
    assert.ok(roResult.afterH >= 160);
    assert.ok(roResult.pixels > 0);

    // 4) Runtime prefers-reduced-motion emulation via CDP
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await new Promise((r) => setTimeout(r, 100));

    const reducedOn = await cdp.evaluate(`(() => {
      const c1 = document.getElementById("box-a").querySelector("canvas");
      const data = c1.getContext("2d").getImageData(0, 0, c1.width, c1.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return false;
      return true;
    })()`);
    assert.equal(reducedOn, true, "Canvas should clear and pause when prefers-reduced-motion becomes reduce");

    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
    await new Promise((r) => setTimeout(r, 140));

    const reducedOff = await cdp.evaluate(`(() => {
      const c1 = document.getElementById("box-a").querySelector("canvas");
      const data = c1.getContext("2d").getImageData(0, 0, c1.width, c1.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
      return false;
    })()`);
    assert.equal(reducedOff, true, "Canvas should resume automatically when prefers-reduced-motion returns to no-preference");

    // 5) Destroy cleans up only targeted instance; stopSnow() destroys remaining instances (v1.0.0 regression)
    const destroyCheck = await cdp.evaluate(`(() => {
      window.__cA.destroy();
      window.__cZ.destroy();
      const mid = {
        hasA: Boolean(document.getElementById("box-a").querySelector("canvas")),
        hasB: Boolean(document.getElementById("box-b").querySelector("canvas")),
        hasZ: Boolean(document.getElementById("box-zero").querySelector("canvas")),
      };
      window.__esmSnow.stopSnow();
      window.__cB.start(); // post-stopSnow start() must safely do nothing
      return {
        ...mid,
        afterStopSnowHasB: Boolean(document.getElementById("box-b").querySelector("canvas")),
      };
    })()`);

    assert.equal(destroyCheck.hasA, false);
    assert.equal(destroyCheck.hasB, true);
    assert.equal(destroyCheck.hasZ, false);
    assert.equal(destroyCheck.afterStopSnowHasB, false);

    // Check zero runtime exceptions in page
    const exceptions = cdp.events.filter((e) => e.method === "Runtime.exceptionThrown");
    assert.equal(exceptions.length, 0, `Unexpected browser exceptions: ${JSON.stringify(exceptions)}`);
  } finally {
    await cdp.close();
    server.close();
  }
});
