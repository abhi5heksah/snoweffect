import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const ESM_PATH = path.join(ROOT, "dist", "index.mjs");
const CJS_PATH = path.join(ROOT, "dist", "index.cjs");
const IIFE_PATH = path.join(ROOT, "dist", "snoweffect.iife.js");

function createMockEnv({
  windowWidth = 1024,
  windowHeight = 768,
  dpr = 1,
  reducedMotion = false,
  hidden = false,
  bodyPresent = true,
  ctxAvailable = true,
  hasResizeObserver = true,
  legacyMatchMedia = false,
} = {}) {
  const createdCanvases = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const mqListeners = new Set();
  const roInstances = [];

  let nextRafId = 1;
  const rafQueue = new Map();

  function makeElement(tagName = "DIV") {
    const el = {
      tagName,
      nodeType: 1,
      children: [],
      parentNode: null,
      clientWidth: windowWidth,
      clientHeight: windowHeight,
      attributes: {},
      style: { cssText: "" },
      setAttribute(k, v) {
        this.attributes[k] = String(v);
      },
      appendChild(child) {
        if (child.parentNode && child.parentNode !== this) {
          const idx = child.parentNode.children.indexOf(child);
          if (idx >= 0) child.parentNode.children.splice(idx, 1);
        }
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) {
          this.children.splice(idx, 1);
          child.parentNode = null;
        }
        return child;
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.removeChild(this);
        }
      },
    };
    return el;
  }

  function makeCanvas() {
    const ops = [];
    const ctx = ctxAvailable
      ? {
          fillStyle: "",
          globalAlpha: 1,
          setTransform(...args) {
            ops.push({ op: "setTransform", args });
          },
          clearRect(...args) {
            ops.push({ op: "clearRect", args });
          },
          beginPath() {
            ops.push({ op: "beginPath" });
          },
          moveTo(x, y) {
            ops.push({ op: "moveTo", x, y });
          },
          arc(x, y, r, s, e) {
            if (r < 0 || !Number.isFinite(r)) {
              throw new Error(`Invalid arc radius: ${r}`);
            }
            ops.push({ op: "arc", x, y, r, s, e });
          },
          fill() {
            ops.push({ op: "fill" });
          },
        }
      : null;

    const canvas = makeElement("CANVAS");
    canvas.width = 0;
    canvas.height = 0;
    canvas.ops = ops;
    canvas.ctx = ctx;
    canvas.getContext = (type) => (type === "2d" ? ctx : null);
    createdCanvases.push(canvas);
    return canvas;
  }

  const body = bodyPresent ? makeElement("BODY") : null;

  const mediaQuery = {
    matches: reducedMotion,
    media: "(prefers-reduced-motion: reduce)",
    ...(legacyMatchMedia
      ? {
          addListener(fn) {
            mqListeners.add(fn);
          },
          removeListener(fn) {
            mqListeners.delete(fn);
          },
        }
      : {
          addEventListener(type, fn) {
            if (type === "change") mqListeners.add(fn);
          },
          removeEventListener(type, fn) {
            if (type === "change") mqListeners.delete(fn);
          },
        }),
  };

  class MockResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      roInstances.push(this);
    }
    observe(target) {
      this.observed.push(target);
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger() {
      if (!this.disconnected) this.cb([]);
    }
  }

  const documentMock = {
    body,
    hidden,
    createElement(tag) {
      if (tag.toLowerCase() === "canvas") return makeCanvas();
      return makeElement(tag.toUpperCase());
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const windowMock = {
    innerWidth: windowWidth,
    innerHeight: windowHeight,
    devicePixelRatio: dpr,
    matchMedia: () => mediaQuery,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
  };

  function install() {
    const prev = {
      window: globalThis.window,
      document: globalThis.document,
      requestAnimationFrame: globalThis.requestAnimationFrame,
      cancelAnimationFrame: globalThis.cancelAnimationFrame,
      ResizeObserver: globalThis.ResizeObserver,
    };

    globalThis.window = windowMock;
    globalThis.document = documentMock;
    globalThis.requestAnimationFrame = (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      rafQueue.delete(id);
    };
    if (hasResizeObserver) {
      globalThis.ResizeObserver = MockResizeObserver;
    } else {
      delete globalThis.ResizeObserver;
    }

    return () => {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    };
  }

  function stepFrame(timestamp) {
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  }

  function setReducedMotion(matches) {
    mediaQuery.matches = matches;
    for (const fn of [...mqListeners]) {
      fn({ matches });
    }
  }

  function setTabHidden(nextHidden) {
    documentMock.hidden = nextHidden;
    for (const fn of [...(docListeners.get("visibilitychange") || [])]) {
      fn();
    }
  }

  function triggerWindowResize(w, h) {
    windowMock.innerWidth = w;
    windowMock.innerHeight = h;
    for (const fn of [...(winListeners.get("resize") || [])]) {
      fn();
    }
  }

  return {
    install,
    makeElement,
    createdCanvases,
    rafQueue,
    stepFrame,
    setReducedMotion,
    setTabHidden,
    triggerWindowResize,
    roInstances,
    docListeners,
    winListeners,
    mqListeners,
    windowMock,
    documentMock,
  };
}

let importCounter = 0;
async function loadFreshEsm() {
  return import(`${pathToFileURL(ESM_PATH).href}?t=${++importCounter}`);
}

test("SSR safety: complete controller API when window/document are missing", async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  delete globalThis.window;
  delete globalThis.document;

  try {
    const { startSnow, stopSnow, pauseSnow, default: def } = await loadFreshEsm();
    assert.equal(def, startSnow);
    const ctrl = startSnow({ count: 50 });
    assert.equal(typeof ctrl.start, "function");
    assert.equal(typeof ctrl.stop, "function");
    assert.equal(typeof ctrl.destroy, "function");
    ctrl.start();
    ctrl.stop();
    ctrl.destroy();
    pauseSnow();
    stopSnow();
  } finally {
    if (prevWin !== undefined) globalThis.window = prevWin;
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test("multi-instance independence, pauseSnow pause/resume, and v1.0.0 stopSnow destroy regression", async () => {
  const env = createMockEnv();
  const restore = env.install();
  try {
    const { startSnow, stopSnow, pauseSnow } = await loadFreshEsm();
    const el1 = env.makeElement("SECTION");
    const el2 = env.makeElement("SECTION");
    el1.clientWidth = 400;
    el1.clientHeight = 300;
    el2.clientWidth = 600;
    el2.clientHeight = 200;

    const c1 = startSnow({ target: el1, count: 10 });
    const c2 = startSnow({ target: el2, count: 20 });

    assert.equal(el1.children.length, 1);
    assert.equal(el2.children.length, 1);
    assert.equal(env.rafQueue.size, 2);

    // Individual stop affects only c1
    c1.stop();
    assert.equal(env.rafQueue.size, 1);
    assert.equal(el1.children.length, 1);

    // Resume c1
    c1.start();
    assert.equal(env.rafQueue.size, 2);

    // pauseSnow() pauses ALL active instances without destroying them
    pauseSnow();
    assert.equal(env.rafQueue.size, 0);
    assert.equal(el1.children.length, 1);
    assert.equal(el2.children.length, 1);

    // Individual resume after pauseSnow()
    c2.start();
    assert.equal(env.rafQueue.size, 1);
    c1.start();
    assert.equal(env.rafQueue.size, 2);

    // Destroy only c1; c2 continues unaffected; post-destroy calls on c1 are no-ops
    c1.destroy();
    assert.equal(el1.children.length, 0);
    assert.equal(el2.children.length, 1);
    assert.equal(env.rafQueue.size, 1);

    c1.start();
    c1.stop();
    c1.destroy();
    assert.equal(env.rafQueue.size, 1);

    // v1.0.0 regression: stopSnow() permanently destroys all remaining active instances
    const el3 = env.makeElement("SECTION");
    el3.clientWidth = 300;
    el3.clientHeight = 200;
    const c3 = startSnow({ target: el3, count: 15 });
    assert.equal(env.rafQueue.size, 2);
    assert.equal(el3.children.length, 1);

    stopSnow();
    assert.equal(el2.children.length, 0);
    assert.equal(el3.children.length, 0);
    assert.equal(env.rafQueue.size, 0);
    assert.equal(env.winListeners.get("resize")?.size || 0, 0);
    assert.equal(env.docListeners.get("visibilitychange")?.size || 0, 0);
    assert.equal(env.mqListeners.size, 0);

    // Controllers destroyed by stopSnow() safely do nothing on start()/stop()
    c2.start();
    c3.start();
    c2.stop();
    assert.equal(env.rafQueue.size, 0);
  } finally {
    restore();
  }
});

test("configuration validation and clamping prevents throws and CSS injection", async () => {
  const env = createMockEnv();
  const restore = env.install();
  try {
    const { startSnow, stopSnow } = await loadFreshEsm();

    // Negative / inverted / extreme values should clamp cleanly
    const c1 = startSnow({
      count: 50000,
      minSize: -10,
      maxSize: -2,
      minSpeed: 10,
      maxSpeed: 2,
      wind: 999,
      opacity: 5,
      zIndex: "1; background: red",
      color: "red; position: fixed",
    });

    const canvas = env.createdCanvases[0];
    assert.ok(canvas.style.cssText.includes("z-index:9999"));
    assert.ok(!canvas.style.cssText.includes("background: red"));

    env.stepFrame(16.6667);
    const arcs = canvas.ops.filter((o) => o.op === "arc");
    assert.equal(arcs.length, 1000); // clamped max count
    for (const a of arcs) {
      assert.ok(a.r >= 0.1 && a.r <= 50);
    }
    assert.equal(canvas.ctx.fillStyle, "#ffffff"); // rejected unsafe color
    assert.equal(canvas.ctx.globalAlpha, 1); // clamped opacity
    c1.destroy();

    // count: 0 does not schedule RAF
    const cZero = startSnow({ count: 0 });
    assert.equal(env.rafQueue.size, 0);
    cZero.destroy();

    // Invalid target does not crash or attach to body
    const bad = startSnow({ target: "#not-an-element" });
    assert.equal(env.documentMock.body.children.length, 0);
    bad.start();
    bad.stop();
    bad.destroy();

    stopSnow();
  } finally {
    restore();
  }
});

test("canvas and DOM failure handling returns safe no-op controllers", async () => {
  // 1) Missing 2D context
  {
    const env = createMockEnv({ ctxAvailable: false });
    const restore = env.install();
    try {
      const { startSnow } = await loadFreshEsm();
      const ctrl = startSnow();
      assert.equal(env.documentMock.body.children.length, 0);
      assert.equal(env.rafQueue.size, 0);
      ctrl.start();
      ctrl.stop();
      ctrl.destroy();
    } finally {
      restore();
    }
  }

  // 2) Missing document.body
  {
    const env = createMockEnv({ bodyPresent: false });
    const restore = env.install();
    try {
      const { startSnow } = await loadFreshEsm();
      const ctrl = startSnow();
      assert.equal(env.rafQueue.size, 0);
      ctrl.start();
      ctrl.stop();
      ctrl.destroy();
    } finally {
      restore();
    }
  }
});

test("prefers-reduced-motion lifecycle respects runtime changes, manual stop, and cleanup", async () => {
  // Starts with reduced motion ON
  {
    const env = createMockEnv({ reducedMotion: true, legacyMatchMedia: true });
    const restore = env.install();
    try {
      const { startSnow } = await loadFreshEsm();
      const ctrl = startSnow({ count: 5 });
      assert.equal(env.rafQueue.size, 0);
      assert.equal(env.mqListeners.size, 1);

      // Manual start() must not override active reduced motion
      ctrl.start();
      assert.equal(env.rafQueue.size, 0);

      // Disabling reduced motion starts animation automatically
      env.setReducedMotion(false);
      assert.equal(env.rafQueue.size, 1);

      // Re-enabling reduced motion stops and clears canvas
      env.setReducedMotion(true);
      assert.equal(env.rafQueue.size, 0);

      // If user explicitly stops while reduced motion is off, toggling reduced motion must stay paused
      env.setReducedMotion(false);
      assert.equal(env.rafQueue.size, 1);
      ctrl.stop();
      assert.equal(env.rafQueue.size, 0);
      env.setReducedMotion(true);
      env.setReducedMotion(false);
      assert.equal(env.rafQueue.size, 0);

      ctrl.destroy();
      assert.equal(env.mqListeners.size, 0);
    } finally {
      restore();
    }
  }

  // Modern addEventListener('change') cleanup
  {
    const env = createMockEnv({ reducedMotion: false, legacyMatchMedia: false });
    const restore = env.install();
    try {
      const { startSnow } = await loadFreshEsm();
      const ctrl = startSnow({ count: 5 });
      assert.equal(env.mqListeners.size, 1);
      assert.equal(env.rafQueue.size, 1);
      ctrl.destroy();
      assert.equal(env.mqListeners.size, 0);
      assert.equal(env.winListeners.get("resize")?.size || 0, 0);
      assert.equal(env.docListeners.get("visibilitychange")?.size || 0, 0);
    } finally {
      restore();
    }
  }
});

test("ResizeObserver, zero-size container recovery, DPR cap, and tab visibility", async () => {
  const env = createMockEnv({ dpr: 4, hasResizeObserver: true });
  const restore = env.install();
  try {
    const { startSnow } = await loadFreshEsm();
    const box = env.makeElement("DIV");
    box.clientWidth = 0;
    box.clientHeight = 0;

    const ctrl = startSnow({ target: box, count: 8 });
    assert.equal(env.rafQueue.size, 0); // zero-sized skips loop
    assert.equal(env.roInstances.length, 1);

    // Container expands via ResizeObserver
    box.clientWidth = 500;
    box.clientHeight = 250;
    env.roInstances[0].trigger();

    const canvas = env.createdCanvases[0];
    assert.equal(canvas.width, 1000); // DPR capped at 2 (500 * 2)
    assert.equal(canvas.height, 500);
    assert.equal(env.rafQueue.size, 1);

    // Redundant trigger with same dimensions does not clear/reallocate canvas
    const prevOpsLen = canvas.ops.length;
    env.roInstances[0].trigger();
    assert.equal(canvas.ops.length, prevOpsLen);

    // Tab becomes hidden -> pauses; visible -> resumes
    env.setTabHidden(true);
    assert.equal(env.rafQueue.size, 0);
    env.setTabHidden(false);
    assert.equal(env.rafQueue.size, 1);

    ctrl.destroy();
    assert.equal(env.roInstances[0].disconnected, true);
  } finally {
    restore();
  }
});

test("timestamp-based animation maintains consistent speed across 60Hz and 120Hz", async () => {
  async function runSimulation(stepMs, totalMs) {
    const env = createMockEnv({ windowWidth: 500, windowHeight: 500 });
    const restore = env.install();
    try {
      const { startSnow } = await loadFreshEsm();
      const ctrl = startSnow({
        count: 1,
        minSpeed: 2,
        maxSpeed: 2,
        wind: 0,
        minSize: 2,
        maxSize: 2,
      });
      const canvas = env.createdCanvases[0];
      let t = 1000;
      const yPositions = [];
      for (let elapsed = 0; elapsed <= totalMs + 0.001; elapsed += stepMs) {
        env.stepFrame(t);
        const arcs = canvas.ops.filter((o) => o.op === "arc");
        yPositions.push(arcs[arcs.length - 1].y);
        t += stepMs;
      }
      ctrl.destroy();
      return yPositions[yPositions.length - 1] - yPositions[0];
    } finally {
      restore();
    }
  }

  const dist60Hz = await runSimulation(1000 / 60, 100);
  const dist120Hz = await runSimulation(1000 / 120, 100);
  assert.ok(Math.abs(dist60Hz - 12) < 0.05, `Expected ~12px at 60Hz, got ${dist60Hz}`);
  assert.ok(Math.abs(dist120Hz - 12) < 0.05, `Expected ~12px at 120Hz, got ${dist120Hz}`);
  assert.ok(Math.abs(dist60Hz - dist120Hz) < 0.05);
});

test("CJS and IIFE builds match ESM public exports", () => {
  const cjs = require(CJS_PATH);
  assert.equal(typeof cjs.startSnow, "function");
  assert.equal(typeof cjs.stopSnow, "function");
  assert.equal(typeof cjs.pauseSnow, "function");
  assert.equal(cjs.default, cjs.startSnow);

  const iifeCode = fs.readFileSync(IIFE_PATH, "utf8");
  const winCtx = { window: {} };
  winCtx.window = winCtx;
  vm.runInNewContext(iifeCode, winCtx);
  assert.equal(typeof winCtx.SnowEffect?.startSnow, "function");
  assert.equal(typeof winCtx.SnowEffect?.stopSnow, "function");
  assert.equal(typeof winCtx.SnowEffect?.pauseSnow, "function");

  // SSR check via CJS and IIFE
  const ssrCtrl = cjs.startSnow();
  assert.equal(typeof ssrCtrl.start, "function");
  assert.equal(typeof ssrCtrl.stop, "function");
  assert.equal(typeof ssrCtrl.destroy, "function");
  cjs.pauseSnow();
  cjs.stopSnow();
});
