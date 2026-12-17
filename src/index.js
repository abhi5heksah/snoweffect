/**
 * @abhi5heksah/snoweffect
 * A tiny, dependency-free snow effect for any website.
 * License: MIT
 */

const LIMITS = {
  count: { min: 0, max: 1000, default: 120 },
  size: { min: 0.1, max: 50, defaultMin: 1, defaultMax: 4 },
  speed: { min: 0, max: 50, defaultMin: 0.5, defaultMax: 2 },
  wind: { min: -20, max: 20, default: 0.5 },
  opacity: { min: 0, max: 1, default: 0.8 },
  zIndex: { min: -2147483648, max: 2147483647, default: 9999 },
  maxDpr: 2,
  maxDeltaMs: 100,
};

const FRAME_MS = 1000 / 60;

const DEFAULTS = {
  count: LIMITS.count.default,
  color: "#ffffff",
  minSize: LIMITS.size.defaultMin,
  maxSize: LIMITS.size.defaultMax,
  minSpeed: LIMITS.speed.defaultMin,
  maxSpeed: LIMITS.speed.defaultMax,
  wind: LIMITS.wind.default,
  opacity: LIMITS.opacity.default,
  zIndex: LIMITS.zIndex.default,
  target: null,
};

const activeInstances = new Set();

function createNoopController() {
  return {
    start() {},
    stop() {},
    destroy() {},
  };
}

function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeOptions(userOptions) {
  const raw = userOptions && typeof userOptions === "object" ? userOptions : {};

  const count = Math.round(
    clampNumber(raw.count, LIMITS.count.min, LIMITS.count.max, DEFAULTS.count)
  );

  let minSize = clampNumber(raw.minSize, LIMITS.size.min, LIMITS.size.max, DEFAULTS.minSize);
  let maxSize = clampNumber(raw.maxSize, LIMITS.size.min, LIMITS.size.max, DEFAULTS.maxSize);
  if (minSize > maxSize) {
    const tmp = minSize;
    minSize = maxSize;
    maxSize = tmp;
  }

  let minSpeed = clampNumber(raw.minSpeed, LIMITS.speed.min, LIMITS.speed.max, DEFAULTS.minSpeed);
  let maxSpeed = clampNumber(raw.maxSpeed, LIMITS.speed.min, LIMITS.speed.max, DEFAULTS.maxSpeed);
  if (minSpeed > maxSpeed) {
    const tmp = minSpeed;
    minSpeed = maxSpeed;
    maxSpeed = tmp;
  }

  const wind = clampNumber(raw.wind, LIMITS.wind.min, LIMITS.wind.max, DEFAULTS.wind);
  const opacity = clampNumber(
    raw.opacity,
    LIMITS.opacity.min,
    LIMITS.opacity.max,
    DEFAULTS.opacity
  );
  const zIndex = Math.trunc(
    clampNumber(raw.zIndex, LIMITS.zIndex.min, LIMITS.zIndex.max, DEFAULTS.zIndex)
  );

  const color =
    typeof raw.color === "string" && raw.color.trim().length > 0 && !/[;{}]/.test(raw.color)
      ? raw.color.trim()
      : DEFAULTS.color;

  const hasTarget = raw.target !== undefined && raw.target !== null;
  const target = hasTarget ? raw.target : null;

  return {
    count,
    color,
    minSize,
    maxSize,
    minSpeed,
    maxSpeed,
    wind,
    opacity,
    zIndex,
    target,
    hasTarget,
  };
}

function isValidElement(el) {
  return (
    Boolean(el) &&
    typeof el === "object" &&
    el.nodeType === 1 &&
    typeof el.appendChild === "function"
  );
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function getNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export function startSnow(userOptions = {}) {
  // Safe for SSR (Next.js, Nuxt, etc.)
  if (typeof window === "undefined" || typeof document === "undefined") {
    return createNoopController();
  }

  const opts = normalizeOptions(userOptions);

  if (opts.hasTarget && !isValidElement(opts.target)) {
    return createNoopController();
  }

  const container = opts.target;
  const mountNode = container || document.body;
  if (!mountNode || typeof mountNode.appendChild !== "function") {
    return createNoopController();
  }

  const canvas = document.createElement("canvas");
  if (!canvas || typeof canvas.getContext !== "function") {
    return createNoopController();
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return createNoopController();
  }

  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = [
    container ? "position:absolute" : "position:fixed",
    "top:0",
    "left:0",
    "width:100%",
    "height:100%",
    "pointer-events:none",
    `z-index:${opts.zIndex}`,
  ].join(";");

  try {
    mountNode.appendChild(canvas);
  } catch {
    return createNoopController();
  }

  let width = 0;
  let height = 0;
  let currentDpr = 0;
  let flakes = [];
  let rafId = null;
  let lastTime = 0;
  let angle = 0;
  let destroyed = false;
  let userPaused = false;
  let tabHidden = typeof document.hidden === "boolean" ? document.hidden : false;

  const reduceQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(reduceQuery && reduceQuery.matches);

  function createFlake(initialSpread) {
    const x = width > 0 ? rand(0, width) : 0;
    const y = height > 0 ? (initialSpread ? rand(0, height) : rand(-height, 0)) : 0;
    return {
      x,
      y,
      r: rand(opts.minSize, opts.maxSize),
      speed: rand(opts.minSpeed, opts.maxSpeed),
      drift: rand(0, Math.PI * 2),
    };
  }

  function clearCanvas() {
    if (width > 0 && height > 0) {
      ctx.clearRect(0, 0, width, height);
    }
  }

  function shouldAnimate() {
    return (
      !destroyed &&
      !userPaused &&
      !reducedMotion &&
      !tabHidden &&
      flakes.length > 0 &&
      width > 0 &&
      height > 0
    );
  }

  function cancelLoop() {
    if (rafId !== null) {
      if (typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    }
    lastTime = 0;
  }

  function scheduleLoop() {
    if (rafId !== null || !shouldAnimate()) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(draw);
    }
  }

  function syncLoop({ clearOnPause = false } = {}) {
    if (shouldAnimate()) {
      scheduleLoop();
    } else {
      cancelLoop();
      if (clearOnPause) {
        clearCanvas();
      }
    }
  }

  function resize() {
    if (destroyed) return;
    const rawDpr = typeof window.devicePixelRatio === "number" && Number.isFinite(window.devicePixelRatio)
      ? window.devicePixelRatio
      : 1;
    const dpr = Math.min(Math.max(rawDpr, 1), LIMITS.maxDpr);

    const rawW = container ? container.clientWidth : window.innerWidth;
    const rawH = container ? container.clientHeight : window.innerHeight;
    const nextWidth = typeof rawW === "number" && Number.isFinite(rawW) && rawW > 0 ? rawW : 0;
    const nextHeight = typeof rawH === "number" && Number.isFinite(rawH) && rawH > 0 ? rawH : 0;

    if (nextWidth === width && nextHeight === height && dpr === currentDpr) {
      return;
    }

    const wasEmpty = width === 0 || height === 0;
    width = nextWidth;
    height = nextHeight;
    currentDpr = dpr;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (width > 0 && height > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (wasEmpty && flakes.length > 0) {
        for (let i = 0; i < flakes.length; i++) {
          flakes[i].x = rand(0, width);
          flakes[i].y = rand(0, height);
        }
      }
    }

    syncLoop();
  }

  function update(dtScale) {
    angle += 0.01 * dtScale;
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.speed * dtScale;
      f.x += Math.sin(angle + f.drift) * opts.wind * dtScale;
      if (f.y > height + f.r) {
        f.y = -f.r;
        f.x = rand(0, width);
      }
      if (f.x > width + f.r) f.x = -f.r;
      if (f.x < -f.r) f.x = width + f.r;
    }
  }

  function draw(timestamp) {
    rafId = null;
    if (!shouldAnimate()) {
      lastTime = 0;
      return;
    }

    const now = typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp : getNow();
    const dtMs = lastTime === 0 ? 0 : Math.max(0, now - lastTime);
    const dtScale = Math.min(dtMs, LIMITS.maxDeltaMs) / FRAME_MS;
    lastTime = now;

    if (dtScale > 0) {
      update(dtScale);
    }

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = opts.color;
    ctx.globalAlpha = opts.opacity;
    ctx.beginPath();
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      ctx.moveTo(f.x + f.r, f.y);
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();

    scheduleLoop();
  }

  function onVisibilityChange() {
    tabHidden = typeof document.hidden === "boolean" ? document.hidden : false;
    syncLoop();
  }

  function onMotionChange(event) {
    reducedMotion = Boolean(event && event.matches);
    syncLoop({ clearOnPause: reducedMotion });
  }

  // Initialize particles and dimensions
  resize();
  flakes = Array.from({ length: opts.count }, () => createFlake(true));

  window.addEventListener("resize", resize);

  let resizeObserver = null;
  if (container && typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
  }

  if (typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  if (reduceQuery) {
    if (typeof reduceQuery.addEventListener === "function") {
      reduceQuery.addEventListener("change", onMotionChange);
    } else if (typeof reduceQuery.addListener === "function") {
      reduceQuery.addListener(onMotionChange);
    }
  }

  const api = {
    stop() {
      if (destroyed) return;
      userPaused = true;
      syncLoop({ clearOnPause: true });
    },
    start() {
      if (destroyed) return;
      userPaused = false;
      syncLoop();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      activeInstances.delete(api);
      cancelLoop();
      window.removeEventListener("resize", resize);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      if (reduceQuery) {
        if (typeof reduceQuery.removeEventListener === "function") {
          reduceQuery.removeEventListener("change", onMotionChange);
        } else if (typeof reduceQuery.removeListener === "function") {
          reduceQuery.removeListener(onMotionChange);
        }
      }
      if (typeof canvas.remove === "function") {
        canvas.remove();
      } else if (canvas.parentNode && typeof canvas.parentNode.removeChild === "function") {
        canvas.parentNode.removeChild(canvas);
      }
    },
  };

  activeInstances.add(api);
  syncLoop();
  return api;
}

export function stopSnow() {
  for (const instance of [...activeInstances]) {
    instance.destroy();
  }
}

export function pauseSnow() {
  for (const instance of activeInstances) {
    instance.stop();
  }
}

export default startSnow;
